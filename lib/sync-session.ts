import { createHmac } from "node:crypto";
import { CompactEncrypt, compactDecrypt } from "jose";
import { NextRequest, NextResponse } from "next/server";
import type { Day } from "./recap";
import { runSync, syncBody, syncConfig, syncLifetime, type SyncConfig } from "./sync-service";

const cookieName = "fit-supplement";
const cookie = {
  path: "/api/google", httpOnly: true, sameSite: "strict",
  secure: process.env.APP_ORIGIN?.startsWith("https://") ?? false,
} as const;
const headers = { "Cache-Control": "private, no-store" };

// Keep a fixed-size exclusion mask in the origin's short-lived HttpOnly
// cookie. Even local development never forwards Health dates to the sync host.
function maskKey() {
  return createHmac("sha256", process.env.GOOGLE_CLIENT_SECRET!).update("fit-sync:mask:v1").digest();
}

function slot(date: string) {
  return (Number(date.slice(5, 7)) - 1) * 31 + Number(date.slice(8)) - 1;
}

function bind(secret: string) {
  return createHmac("sha256", secret).update("binding").digest("base64url");
}

export function forgetSync(response: NextResponse) {
  response.cookies.set(cookieName, "", { ...cookie, maxAge: 0 });
}

export async function openSync(config: SyncConfig, idToken: string, nonce: string, offset: number, days: Day[], manage = false) {
  if (!nonce.startsWith(manage ? "fit-manage-" : "fit-sync-")) throw new Error("Invalid request");
  const mask = new Uint8Array(12 * 31);
  for (const day of days) mask[slot(day.date)] = 1;
  const secret = await new CompactEncrypt(mask).setProtectedHeader({ alg: "dir", enc: "A256GCM" }).encrypt(maskKey());
  const result = await runSync(config, { action: "open", binding: bind(secret), idToken, nonce, offset });
  return {
    sync: { ticket: result.ticket, hasHistory: result.hasHistory, tag: sessionTag(secret) },
    supplements: result.days,
    attach(response: NextResponse) {
      response.cookies.set(cookieName, secret, { ...cookie, maxAge: syncLifetime });
    },
  };
}

export async function changeSync(request: NextRequest) {
  const config = syncConfig();
  const secret = request.cookies.get(cookieName)?.value;
  const fail = () => new NextResponse(null, { status: 403, headers });
  if (!config || !secret ||
    request.headers.get("origin") !== (process.env.APP_ORIGIN || "http://localhost:3000")) return fail();
  try {
    const { action, ticket, consent, days } = await syncBody(request);
    if (action === "exit") {
      // An old tab must not expire a newer sign-in's cookie.
      if (request.headers.get("x-fit-session") !== sessionTag(secret)) return fail();
      const response = new NextResponse(null, { status: 204, headers });
      forgetSync(response);
      return response;
    }
    const { plaintext: mask } = await compactDecrypt(secret, maskKey(), {
      keyManagementAlgorithms: ["dir"], contentEncryptionAlgorithms: ["A256GCM"],
    });
    const binding = bind(secret);
    if (action !== "remove" && (action !== "save" || consent !== true ||
      !Array.isArray(days) || !days.length || days.length > 366 ||
      days.some(day => mask[slot(day.date)] !== 0))) return fail();
    const result = await runSync(config, action === "remove"
      ? { action, ticket, binding }
      : { action, ticket, binding, consent, days });
    return NextResponse.json({ ticket: result.ticket, hasHistory: result.hasHistory }, { headers });
  } catch {
    return fail();
  }
}

function sessionTag(secret: string) {
  return createHmac("sha256", secret).update("exit").digest("base64url");
}
