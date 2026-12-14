import { createHmac, randomBytes } from "node:crypto";
import { EncryptJWT, jwtDecrypt } from "jose";
import { NextRequest, NextResponse } from "next/server";
import { fetchYearToDate, HealthError, scope } from "./health";
import { mergeFitDays } from "./fit-recovery";
import { syncConfig } from "./sync-service";
import { createSyncStore } from "./sync-store";

const site = "https://fit-wrapped.netlify.app";
const issuer = `fit-wrapped:health-return:v1:${site}`;
const lifetime = 30 * 86400;
const headers = { "Cache-Control": "private, no-store" };
const cookie = { path: "/api/google/return", secure: true, httpOnly: true, sameSite: "strict" } as const;
const validId = /^[\w-]{43}$/;

export function returnConfig(env = process.env) {
  const { GOOGLE_CLIENT_ID: client, GOOGLE_CLIENT_SECRET: secret, FIT_REFRESH_KEY: key } = env;
  if (env.NODE_ENV !== "production" || env.APP_ORIGIN !== site ||
      (env.CONTEXT && env.CONTEXT !== "production") || !client || !secret ||
      !key || !/^[\da-f]{64}$/i.test(key) || key.toLowerCase() === env.FIT_SYNC_KEY?.toLowerCase() ||
      key === secret) return;
  return { client, secret, key: Buffer.from(key, "hex") };
}

export function googleRead(origin: string, healthUserId: string) {
  return {
    fetchedAt: Date.now(),
    profile: createHmac("sha256", process.env.GOOGLE_CLIENT_SECRET!)
      .update(`fit-refresh:v1:${origin}:${healthUserId}`).digest("base64url"),
  };
}

export function browserOffset(request: Request) {
  const zone = Number(request.headers.get("x-timezone-offset"));
  return Number.isInteger(zone) && Math.abs(zone) <= 840 ? zone : 0;
}

// Separate names keep a cancelled account switch or late logout from
// overwriting another sign-in. The id alone cannot authorize any read.
const name = (id: string) => `__Secure-fit-return-${id}`;

export async function prepareReturn(profile: string, token: { refresh_token?: string; refresh_token_expires_in?: number },
  sub?: string, id = randomBytes(32).toString("base64url"), expires?: number) {
  const config = returnConfig();
  const refresh = token.refresh_token;
  if (!config || typeof refresh !== "string" || !refresh || refresh.length > 1024) return;
  const now = Math.floor(Date.now()/1000);
  const maxAge = Math.min(lifetime, token.refresh_token_expires_in ?? lifetime, expires ? expires - now : lifetime);
  if (!Number.isSafeInteger(maxAge) || maxAge <= 0) return;
  const sealed = await new EncryptJWT({ refresh, profile, sub })
    .setProtectedHeader({ alg:"dir", enc:"A256GCM" }).setIssuer(issuer)
    .setAudience(config.client).setJti(id).setIssuedAt(now).setExpirationTime(now + maxAge).encrypt(config.key);
  return { id, attach(res: NextResponse) { res.cookies.set(name(id), sealed, { ...cookie, maxAge }); } };
}

export async function onReturn(request: NextRequest) {
  const reply = (error: string, status: number) => NextResponse.json({ error }, { status, headers });
  const id = request.headers.get("x-fit-return");
  if (request.headers.get("origin") !== site || request.nextUrl.origin !== site || !id || !validId.test(id)) {
    return reply("permission",403);
  }
  // Allow forgetting even after a deployment disables or rotates the key.
  function forget(status: 204 | 401) {
    const response = new NextResponse(null, { status, headers });
    response.cookies.set(name(id!), "", { ...cookie, maxAge: 0 });
    return response;
  }
  if (request.method === "DELETE") return forget(204);
  const config = returnConfig();
  if (!config) return reply("config",503);
  const value = request.cookies.get(name(id))?.value;
  if (!value) return forget(401);
  const session = await jwtDecrypt(value, config.key, {
    issuer, audience: config.client, requiredClaims:["exp","iat","jti","refresh","profile"],
    keyManagementAlgorithms:["dir"], contentEncryptionAlgorithms:["A256GCM"], maxTokenAge: lifetime,
  }).catch(() => undefined);
  const payload = session?.payload;
  if (!payload || payload.jti !== id || typeof payload.refresh !== "string" ||
      payload.profile !== request.headers.get("x-fit-profile")) return forget(401);
  const sync = syncConfig();
  if (!!payload.sub !== !!sync) return forget(401);
  try {
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method:"POST", cache:"no-store", redirect:"error", signal:AbortSignal.timeout(12000),
      body: new URLSearchParams({ grant_type:"refresh_token", refresh_token:payload.refresh,
        client_id: config.client, client_secret: config.secret }),
    });
    const token = await response.json();
    if (!response.ok) return token.error === "invalid_grant" ? forget(401) : reply("api",502);
    if (!token.access_token || (token.scope && !token.scope.split(" ").includes(scope))) return forget(401);
    const offset = browserOffset(request);
    const health = await fetchYearToDate(token.access_token, offset, healthUserId =>
      googleRead(site,healthUserId).profile === payload.profile);
    if (!health.days.length) return reply("empty",422);
    const google = googleRead(site,health.healthUserId);
    // Restore supplements only for the subject verified at opt-in. Never
    // mint a new write/delete ticket or upload any activity on a return.
    const today = new Date(google.fetchedAt - offset*60000).toISOString().slice(0,10);
    const merged = sync?.mode === "host" && payload.sub
      ? mergeFitDays(health.days,(await createSyncStore(sync.key).read(payload.sub,today)).days,today)
      : undefined;
    const res = NextResponse.json({ days: merged ?? health.days, google, recovered: !!merged }, { headers });
    if (token.refresh_token) {
      (await prepareReturn(google.profile,token,payload.sub,id,payload.exp))?.attach(res);
    }
    return res;
  } catch (error) {
    if (error instanceof HealthError && ["permission","unlinked"].includes(error.message)) return forget(401);
    return reply("api",502);
  }
}
