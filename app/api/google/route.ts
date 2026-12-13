import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { fetchYearToDate, HealthError, scope } from "../../../lib/health";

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
    const params = new URLSearchParams({
      client_id, redirect_uri, state, scope, response_type: "code",
      access_type: "online", prompt: "select_account",
      code_challenge_method: "S256",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    });
    const res = NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`, { headers });
    res.cookies.set("fit-auth", `${state}.${verifier}`, { ...cookie, maxAge: 600 });
    return res;
  }
  const [state, verifier] = request.cookies.get("fit-auth")?.value.split(".") ?? [];
  if (!state || !verifier || state !== query.get("state")) return fail("expired");
  const code = query.get("code");
  if (!code || query.has("error")) return fail("permission");
  // Leave the callback URL immediately. The one-time code is exchanged server-side on POST.
  const res = NextResponse.redirect(`${origin}/#connected`, { headers });
  res.cookies.set("fit-auth", "", { ...cookie, maxAge: 0 });
  res.cookies.set("fit-code", JSON.stringify({ code, verifier }), { ...cookie, maxAge: 120 });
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
    const { code, verifier } = JSON.parse(pending);
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", cache: "no-store", signal: AbortSignal.timeout(12000),
      body: new URLSearchParams({
        code, code_verifier: verifier, redirect_uri, grant_type: "authorization_code",
        client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      }),
    });
    if (!response.ok) return reply({ error: "expired" }, 401);
    const token = await response.json();
    if (!token.access_token || (token.scope && !token.scope.split(" ").includes(scope))) {
      return reply({ error: "permission" }, 403);
    }
    const offset = Number(request.headers.get("x-timezone-offset") || 0);
    return reply({ days: await fetchYearToDate(token.access_token, offset) });
  } catch (e) {
    if (e instanceof HealthError && e.message === "unlinked") {
      return reply({ error: "unlinked" }, 409);
    }
    return reply({ error: e instanceof HealthError ? e.message : "api" }, 502);
  }
}
