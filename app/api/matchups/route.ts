import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { MatchError, matchups } from "../../../lib/matchups-store";
import { iso } from "../../../lib/recap";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store" };
const fail = (error: string, status: number) => NextResponse.json({ error }, { headers, status });

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== request.headers.get("host")
    || request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return fail("Open Matchups on this site to continue.", 403);
  }
  if (Number(request.headers.get("content-length")) > 2048) return fail("Request too large.", 413);
  const input = await request.json().catch(() => null);
  if (!input || typeof input !== "object" || Array.isArray(input) || JSON.stringify(input).length > 2048) {
    return fail("Invalid matchup request.", 400);
  }
  let key = request.cookies.get("fit-matchups")?.value;
  if (!key || !/^[a-f0-9]{64}$/.test(key)) {
    if (input.action !== "read") return fail("Allow cookies and reload to manage matchups.", 403);
    key = randomBytes(32).toString("hex");
  }
  try {
    const owner = createHash("sha256").update(key).digest("hex");
    const data = matchups(input, owner, iso(Date.now()));
    const response = NextResponse.json(data, { headers });
    response.cookies.set("fit-matchups", key, {
      path: "/api/matchups", httpOnly: true, sameSite: "strict", secure: origin.startsWith("https:"),
      maxAge: 365 * 86400,
    });
    return response;
  } catch (e) {
    if (e instanceof MatchError) return fail(e.message, e.status);
    return fail("Matchup storage is unavailable. Check the server’s .fit-data folder.", 503);
  }
}
