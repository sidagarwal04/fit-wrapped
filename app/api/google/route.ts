import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { fetchYearToDate, HealthError, scope } from "../../../lib/health";
import { syncConfig, syncSubject } from "../../../lib/sync-service";
import { browserOffset, googleRead, prepareReturn, returnConfig } from "../../../lib/return-session";
import { changeSync, forgetSync, openSync } from "../../../lib/sync-session";
import { mergeFitDays } from "../../../lib/fit-recovery";

const origin = process.env.APP_ORIGIN || "http://localhost:3000";
const redirect_uri = `${origin}/api/google`;
const headers = { "Cache-Control": "private, no-store" };
const cookie = {
  httpOnly: true, secure: origin.startsWith("https://"),
  sameSite: "lax", path: "/api/google",
} as const;
const random = () => randomBytes(32).toString("base64url");

function fail(reason: string) {
  const res = NextResponse.redirect(`${origin}/#error=${reason}`, { headers });
  res.cookies.set("fit-auth", "", { ...cookie, maxAge: 0 });
  return res;
}

export function GET(request: NextRequest) {
  const client_id = process.env.GOOGLE_CLIENT_ID;
  if (!client_id || !process.env.GOOGLE_CLIENT_SECRET) return fail("config");
  const query = request.nextUrl.searchParams;
  if (query.has("start")) {
    const verifier = random();
    const state = random();
    const manage = query.get("start") === "manage";
    const automatic = query.get("start") === "auto" && !!returnConfig() &&
      request.nextUrl.origin === origin && request.headers.get("sec-fetch-site") === "same-origin";
    const nonce = syncConfig() ? `fit-${manage ? "manage" : "sync"}-${random()}` : undefined;
    if (manage && !nonce) return fail("config");
    const params = new URLSearchParams({
      client_id, redirect_uri, state, response_type: "code",
      scope: manage ? "openid" : nonce ? `openid ${scope}` : scope,
      ...(nonce && { nonce }),
      access_type: automatic ? "offline" : "online", prompt: automatic ? "select_account consent" : "select_account",
      code_challenge_method: "S256",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    });
    const res = NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`, { headers });
    forgetSync(res);
    res.cookies.set("fit-code", "", { ...cookie, maxAge: 0 });
    const pending = automatic ? [state, verifier, nonce, "auto"].join(".")
      : nonce ? [state, verifier, nonce].join(".") : `${state}.${verifier}`;
    res.cookies.set("fit-auth", pending, { ...cookie, maxAge: 600 });
    return res;
  }
  const [state, verifier, extra, choice] = request.cookies.get("fit-auth")?.value.split(".") ?? [];
  const nonce = extra?.startsWith("fit-") ? extra : undefined;
  if (!state || !verifier || state !== query.get("state")) return fail("expired");
  const code = query.get("code");
  if (!code || query.has("error")) return fail("permission");
  // Leave the callback URL immediately. The one-time code is exchanged server-side on POST.
  const res = NextResponse.redirect(`${origin}/#connected`, { headers });
  res.cookies.set("fit-auth", "", { ...cookie, maxAge: 0 });
  res.cookies.set("fit-code", JSON.stringify({ code, verifier, nonce, automatic: choice === "auto" || undefined }),
    { ...cookie, maxAge: 120 });
  return res;
}

export async function POST(request: NextRequest) {
  const reply = (data: object, status = 200) => {
    const res = NextResponse.json(data, { status, headers });
    res.cookies.set("fit-code", "", { ...cookie, maxAge: 0 });
    return res;
  };
  const pending = request.cookies.get("fit-code")?.value;
  if (!pending || request.headers.get("origin") !== origin) return reply({ error: "expired" }, 403);
  try {
    const { code, verifier, nonce, automatic } = JSON.parse(pending);
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12000),
      body: new URLSearchParams({
        code, code_verifier: verifier, redirect_uri, grant_type: "authorization_code",
        client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      }),
    });
    if (!response.ok) return reply({ error: "expired" }, 401);
    const token = await response.json();
    const manage = nonce?.startsWith("fit-manage-") ?? false;
    if (!token.access_token || (!manage && token.scope && !token.scope.split(" ").includes(scope))) {
      return reply({ error: "permission" }, 403);
    }
    const offset = browserOffset(request);
    const health = manage ? undefined : await fetchYearToDate(token.access_token, offset);
    const days = health?.days ?? [];
    // Local comparison only. Never send the Health ID to the browser or sync
    // service, or accept a browser-supplied marker as authorization.
    const google = health && googleRead(origin,health.healthUserId);
    const config = syncConfig();
    // Require both the server's OAuth intent and the initiating tab's opt-in.
    // Missing offline permission must not break an otherwise successful import.
    async function imported(data: object) {
      if (!automatic || !google || !days.length || request.headers.get("x-fit-opt-in") !== "yes" ||
          request.nextUrl.origin !== origin || !returnConfig()) return reply(data);
      try {
        const sub = config && await syncSubject(config.client,token.id_token,nonce);
        const session = await prepareReturn(google.profile,token,sub);
        const res = reply({ ...data, returnId:session?.id });
        session?.attach(res);
        return res;
      } catch { return reply(data); }
    }
    if (!config || !nonce) return manage ? reply({ error: "expired" }, 403) : imported({ days, google });
    try {
      const session = await openSync(config, token.id_token, nonce, offset, days, manage);
      const today = new Date(Date.now() - offset * 60000).toISOString().slice(0, 10);
      const merged = mergeFitDays(days, session.supplements, today);
      const res = await imported({ days: merged ?? days, google, emptyHealth: !days.length, recovered: !!merged, sync: session.sync, manage });
      session.attach(res);
      return res;
    } catch {
      // A missing identity grant, expired session or storage outage must not
      // stop a successful read-only Health import or imply there is no history.
      return reply({ days, google, manage, syncFailed: true });
    }
  } catch (e) {
    if (e instanceof HealthError && e.message === "unlinked") {
      return reply({ error: "unlinked" }, 409);
    }
    return reply({ error: e instanceof HealthError ? e.message : "api" }, 502);
  }
}

export async function PATCH(request: NextRequest) {
  return changeSync(request);
}
