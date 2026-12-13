import test from "node:test";
import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { GET, POST } from "../app/api/google/route";
import { fetchYearToDate, scope } from "../lib/health";
import { DAY } from "../lib/recap";

const identityUrl = "https://health.googleapis.com/v4/users/me/identity";

test("closed-open 90-day windows cover 2026 exactly, follow pagination and convert millimeters", async t => {
  t.mock.method(Date, "now", () => Date.UTC(2026, 11, 31, 12));
  const start = Date.UTC(2026, 0, 1);
  let cursor = start;
  const date = { year: 2026, month: 1, day: 2 };
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    if (url === identityUrl) return Response.json({ healthUserId: "example" });
    if (url.includes("/exercise/")) return Response.json({});
    const { range, pageToken, windowSizeDays } = JSON.parse(String(init.body));
    assert.equal(windowSizeDays, 1);
    const time = (d: typeof date) => Date.UTC(d.year, d.month - 1, d.day);
    const from = time(range.start.date), to = time(range.end.date);
    if (url.endsWith("/steps/dataPoints:dailyRollUp") && !pageToken) {
      assert.equal(from, cursor);
      assert.ok(to - from <= 90 * DAY);
      cursor = to;
    }
    if (from !== start) return Response.json({});
    const civilStartTime = { date };
    if (url.includes("/distance/")) {
      return Response.json({ rollupDataPoints: [{ civilStartTime, distance: { millimetersSum: "2543000" } }] });
    }
    if (!url.includes("/steps/")) return Response.json({});
    if (!pageToken) return Response.json({ rollupDataPoints: [{ civilStartTime }], nextPageToken: "second" });
    assert.equal(pageToken, "second");
    return Response.json({ rollupDataPoints: [{ civilStartTime, steps: { countSum: "3000" } }] });
  });
  assert.deepEqual((await fetchYearToDate("example")).days, [{ date: "2026-01-02", steps: 3000, meters: 2543 }]);
  assert.equal(cursor, Date.UTC(2027, 0, 1));
});

test("daily activity and paginated exercise use local dates, actual minutes and active-only energy", async t => {
  t.mock.method(Date, "now", () => Date.UTC(2025, 0, 15, 12));
  const civilStartTime = { date: { year: 2025, month: 1, day: 1 } };
  const filters: string[] = [];
  const windows: number[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    if (url === identityUrl) return Response.json({ healthUserId: "example" });
    const path = new URL(url);
    if (path.pathname.endsWith("/exercise/dataPoints:reconcile")) {
      assert.equal(init.method, "GET");
      assert.equal(init.body, undefined);
      filters.push(path.searchParams.get("filter")!);
      if (path.searchParams.get("pageToken") === "again") {
        return Response.json({ dataPoints: [{ exercise: {
          exerciseType: "STRENGTH_TRAINING",
          interval: { startTime: "2025-01-03T01:00:00Z", endTime: "2025-01-03T01:20:00Z", startUtcOffset: "-14400s" },
        } }] });
      }
      return Response.json({ nextPageToken: "again", dataPoints: [{ exercise: {
        exerciseType: "BIKING", activeDuration: "1800s",
        interval: { startTime: "2024-12-31T19:00:00Z", endTime: "2024-12-31T19:40:00Z", startUtcOffset: "19800s" },
        metricsSummary: { distanceMillimeters: 5000000, steps: "100", caloriesKcal: 210 },
      } }] });
    }
    const point = (data: object) => Response.json({ rollupDataPoints: [{ civilStartTime, ...data }] });
    if (url.includes("/steps/")) return point({ steps: { countSum: "0" } });
    if (url.includes("/distance/")) return Response.json({}, { status: 403 });
    if (url.includes("/active-energy-burned/")) return point({ activeEnergyBurned: { kcalSum: 213.5 } });
    assert.ok(url.includes("/active-minutes/"));
    const { range } = JSON.parse(String(init.body));
    windows.push(range.end.date.day - range.start.date.day);
    return point({ activeMinutes: { activeMinutesRollupByActivityLevel: [
      { activityLevel: "LIGHT", activeMinutesSum: "20" }, { activityLevel: "VIGOROUS", activeMinutesSum: "10" },
    ] } });
  });
  assert.deepEqual((await fetchYearToDate("example")).days, [
    { date: "2025-01-01", steps: 0, kcal: 213.5, minutes: 30, workouts: [
      { date: "2025-01-01", time: "00:30", type: "Cycling", minutes: 30, meters: 5000, steps: 100 },
    ] },
    { date: "2025-01-02", steps: 0, missingSteps: true, workouts: [
      { date: "2025-01-02", time: "21:00", type: "Strength", minutes: 20 },
    ] },
  ]);
  assert.deepEqual(windows, [14, 1]);
  assert.deepEqual(filters, Array(2).fill('exercise.interval.civil_start_time >= "2025-01-01T00:00:00" AND exercise.interval.civil_start_time < "2025-01-16T00:00:00"'));
});

test("unlinked accounts never request activity or carry a year into retry", async t => {
  const origin = process.env.APP_ORIGIN || "http://localhost:3000";
  const post = new NextRequest(`${origin}/api/google`, { method: "POST", headers: { origin } });
  post.cookies.set("fit-code", JSON.stringify({ code: "mock-code", verifier: "test", year: 2025 }));
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    calls.push(url);
    if (url === "https://oauth2.googleapis.com/token") return Response.json({ scope, access_token: "mock-access" });
    return Response.json({ error: {
      status: "FAILED_PRECONDITION",
      details: [{ reason: "ACCOUNT_NOT_LINKED", metadata: { redirect_uri: "https://fitbit.google.com/auth/signup" } }],
    } }, { status: 400 });
  });
  const reply = await POST(post);
  assert.deepEqual(calls, ["https://oauth2.googleapis.com/token", identityUrl]);
  assert.equal(reply.status, 409);
  assert.equal(reply.cookies.get("fit-code")?.maxAge, 0);
  assert.deepEqual(await reply.json(), { error: "unlinked" });
});

test("other identity failures stop the import without suggesting account setup", async t => {
  const calls: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string) => {
    calls.push(url);
    return calls.length === 1 ? Response.json({}, { status: 403 }) : Response.json({});
  });
  await assert.rejects(fetchYearToDate("example"), /permission/);
  await assert.rejects(fetchYearToDate("example"), /api/);
  assert.deepEqual(calls, [identityUrl, identityUrl]);
});

test("an account unlinked after the identity check still gets setup guidance", async t => {
  t.mock.method(Date, "now", () => Date.UTC(2027, 0, 1));
  t.mock.method(globalThis, "fetch", async (url: string) => url === identityUrl
    ? Response.json({ healthUserId: "example" })
    : Response.json({ error: "ACCOUNT_NOT_LINKED" }, { status: 403 }));
  await assert.rejects(fetchYearToDate("example"), /unlinked/);
});

test("Google authorization round trip uses only the read scope and returns daily totals, not tokens", async t => {
  t.mock.method(Date, "now", () => Date.UTC(2028, 1, 29, 12));
  process.env.GOOGLE_CLIENT_ID = "mock-client";
  process.env.GOOGLE_CLIENT_SECRET = "mock-secret";
  const origin = process.env.APP_ORIGIN || "http://localhost:3000";
  const base = `${origin}/api/google`;
  const first = GET(new NextRequest(`${base}?start&year=2025`));
  const consent = new URL(first.headers.get("location")!);
  assert.equal(consent.searchParams.get("scope"), scope);
  assert.equal(consent.searchParams.get("redirect_uri"), base);
  const state = consent.searchParams.get("state")!;
  const cookie = first.cookies.get("fit-auth")!;
  assert.equal(cookie.value.split(".").length, 2);
  const cb = new NextRequest(`${base}?state=${state}&code=mock-code&year=2024`);
  cb.cookies.set(cookie.name, `${cookie.value}.2023`); // Legacy sign-in cookie.
  const redirect = GET(cb);
  assert.equal(redirect.headers.get("location"), `${origin}/#connected`);
  const pending = redirect.cookies.get("fit-code")!;
  assert.deepEqual(JSON.parse(pending.value), { code: "mock-code", verifier: cookie.value.split(".")[1] });
  const post = new NextRequest(base, { method: "POST", headers: { origin } });
  post.cookies.set(pending.name, pending.value);
  const ranges: { start: { date: object }; end: { date: object } }[] = [];
  const calls: string[] = [];
  let profile = "private-id";
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    if (url.includes("oauth2")) return Response.json({ scope, access_token: "mock-access" });
    calls.push(url);
    if (url === identityUrl) {
      assert.equal(init.method, "GET");
      assert.equal(init.body, undefined);
      assert.equal(new Headers(init.headers).get("Authorization"), "Bearer mock-access");
      return Response.json({ healthUserId: profile });
    }
    if (url.includes("/steps/")) ranges.push(JSON.parse(String(init.body)).range);
    return Response.json({ rollupDataPoints: [] });
  });
  const reply = await POST(post);
  assert.equal(reply.status, 200);
  assert.equal(calls[0], identityUrl);
  assert.ok(calls.slice(1).every(url => url.startsWith("https://health.googleapis.com/v4/users/me/dataTypes/")));
  assert.equal(reply.cookies.get("fit-code")?.maxAge, 0);
  const result = await reply.json();
  assert.equal(result.google.fetchedAt,Date.now());
  assert.match(result.google.profile,/^[\w-]{43}$/);
  assert.deepEqual(result.days,[]);
  assert.doesNotMatch(JSON.stringify(result),/private-id|mock-access|mock-secret/);
  assert.deepEqual(ranges[0].start.date, { year: 2028, month: 1, day: 1 });
  assert.deepEqual(ranges.at(-1)?.end.date, { year: 2028, month: 3, day: 1 });
  assert.equal((await (await POST(post)).json()).google.profile,result.google.profile);
  profile = "other-private-id";
  assert.notEqual((await (await POST(post)).json()).google.profile,result.google.profile);
});

for (const { now, offset, year, endDay } of [
  { now: "2027-12-31T18:29:59Z", offset: "-330", year: 2027, endDay: 1 },
  { now: "2027-12-31T18:30:00Z", offset: "-330", year: 2028, endDay: 2 },
  { now: "2028-01-01T02:00:00Z", offset: "480", year: 2027, endDay: 1 },
  { now: "2028-01-01T02:00:00Z", offset: "999999", year: 2028, endDay: 2 },
]) {
  test(`Google imports use local year to date at ${now} with offset ${offset}, ignoring stale years`, async t => {
    t.mock.method(Date, "now", () => Date.parse(now));
    const origin = process.env.APP_ORIGIN || "http://localhost:3000";
    const post = new NextRequest(`${origin}/api/google?year=2023`, {
      method: "POST", headers: { origin, "x-timezone-offset": offset },
    });
    post.cookies.set("fit-code", JSON.stringify({ code: "mock-code", verifier: "test", year: 2024 }));
    const ranges: { start: { date: object }; end: { date: object } }[] = [];
    const filters: string[] = [];
    t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
      if (url.includes("oauth2")) return Response.json({ scope, access_token: "mock-access" });
      if (url === identityUrl) return Response.json({ healthUserId: "example" });
      if (url.includes("/steps/")) ranges.push(JSON.parse(String(init.body)).range);
      if (url.includes("/exercise/")) filters.push(new URL(url).searchParams.get("filter")!);
      return Response.json({});
    });
    const reply = await POST(post);
    assert.equal(reply.status, 200);
    assert.deepEqual(ranges[0].start.date, { year, month: 1, day: 1 });
    assert.deepEqual(ranges.at(-1)?.end.date, { year: 2028, month: 1, day: endDay });
    assert.ok(filters[0].includes(`>= "${year}-01-01T00:00:00"`));
    assert.ok(filters.at(-1)?.endsWith(`< "2028-01-0${endDay}T00:00:00"`));
  });
}
