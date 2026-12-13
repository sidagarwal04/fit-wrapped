import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { NextRequest } from "next/server";
import { POST } from "../app/api/matchups/route";
import { aggregate, currentIndex, preset, round, standings, type Player } from "../lib/matchups";
import { matchups } from "../lib/matchups-store";

const today = "2026-12-13";
const week = preset(today, "week");
const challenge = { action: "create", name: "Sunday striders", metric: "steps", alias: "Lee", ...week, repeat: "weekly" };

function temporary(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "fit-matchups-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("UTC periods roll over on Mondays and clamp custom month ends without drifting", () => {
  assert.deepEqual(week, { start: "2026-12-07", end: today });
  assert.deepEqual(preset("2028-02-16", "month"), { start: "2028-02-01", end: "2028-02-29" });
  const weekly = { ...week, repeat: "weekly" as const };
  assert.equal(currentIndex(weekly, today), 0);
  assert.equal(currentIndex(weekly, "2026-12-14"), 1);
  assert.deepEqual(round(weekly, 3), { start: "2026-12-28", end: "2027-01-03" });
  const monthly = { ...week, start: "2026-01-31", repeat: "monthly" as const };
  assert.deepEqual(round(monthly, 1), { start: "2026-02-28", end: "2026-03-30" });
  assert.equal(currentIndex(monthly, "2026-02-28"), 1);
  assert.equal(currentIndex(monthly, "2026-03-30"), 1);
  assert.equal(currentIndex(monthly, "2026-03-31"), 2);
});

test("scoring excludes demos, future data, duplicates, unavailable metrics and missing dates", () => {
  const days = [
    { date: "2026-12-06", steps: 21000, minutes: 60 },
    { date: "2026-12-07", steps: 9000 },
    { date: "2026-12-07", steps: 10000, meters: 7777.6 },
    { date: "2026-12-08", steps: 17000, minutes: 30 },
    { date: "2026-12-10", steps: 10000, meters: 1222.6 },
    { date: "2026-12-11", steps: 10000, missingSteps: true, minutes: 20 },
    { date: "2026-12-12", steps: 10000 },
  ];
  const through = "2026-12-11";
  assert.equal(aggregate(days, "Demo", "steps", week, today), null);
  assert.equal(aggregate(days, "Google Health", "steps", week, through), 37000);
  assert.equal(aggregate(days, "Apple Health", "distance", week, through), 9000);
  assert.equal(aggregate(days, "Takeout", "minutes", week, through), 50);
  assert.equal(aggregate(days, "Takeout", "streak", week, today), 2);
  assert.equal(aggregate([days[1]], "Takeout", "minutes", week, today), null);
  assert.equal(aggregate([days[1]], "Takeout", "streak", week, today), 0);
  assert.equal(aggregate(days, "Takeout", "steps", week, "2026-12-14"), null);
});

test("rankings allow ties, use gaps to the leader and distinguish no sync from zero", () => {
  const ranked = standings([0, 90, 90, 30, null].map((score, i): Player => ({
    alias: String(i), scores: score === null ? {} : { [today]: score },
  })), today);
  assert.deepEqual(ranked.map(p => [p.rank, p.gap]), [[1, 0], [1, 0], [3, 60], [4, 90], [null, null]]);
});

test("a private invite exposes no participants, membership caps at 11, deletion respects roles", t => {
  const dir = temporary(t);
  const run = (owner: string, input: Record<string, unknown>) => matchups(input, owner, today, dir);
  const id = run("host", challenge).focus!;
  assert.match(id, /^[\w-]{24}$/);
  assert.equal(run("host", { ...challenge, name: "Second challenge" }).matches.length, 2);
  assert.deepEqual(run("other", { action: "read" }).matches, []);
  const invited = run("other", { action: "read", invite: id });
  assert.equal(invited.invitation?.count, 1);
  assert.ok(!JSON.stringify(invited).includes("Lee"));
  assert.throws(() => run("other", { action: "join", id, alias: " lee " }), /taken/);
  assert.throws(() => run("other", { action: "sync", id, round: week.start, total: 100 }), /Join/);
  for (let i = 1; i <= 10; i++) run(`owner${i}`, { action: "join", id, alias: `Friend ${i}` });
  assert.throws(() => run("other", { action: "join", id, alias: "Friend 11" }), /full/);
  assert.throws(() => run("owner1", { action: "delete", id }), /available/);
  assert.throws(() => run("host", { action: "leave", id }), /available/);
  run("owner1", { action: "sync", id, total: 31123, round: week.start });
  run("owner1", { action: "leave", id });
  assert.ok(!readFileSync(join(dir, "matchups.json"), "utf8").includes("31123"));
  run("host", { action: "delete", id });
  assert.equal(run("owner2", { action: "read", invite: id }).invalidInvite, true);
  assert.equal(run("host", { action: "read" }).matches.length, 1);
});

test("sync only replaces the caller's active round and preserves completed rounds", t => {
  const dir = temporary(t);
  const id = matchups(challenge, "host", today, dir).focus;
  matchups({ action: "join", id, alias: "Mo" }, "guest", today, dir);
  const sync = { action: "sync", id, round: week.start, total: 342, alias: "Lee" };
  matchups(sync, "guest", today, dir);
  matchups({ ...sync, total: 420 }, "guest", today, dir);
  const next = "2026-12-14";
  assert.throws(() => matchups(sync, "guest", next, dir), /isn’t live/);
  const board = matchups({ ...sync, round: next, total: 7 }, "guest", next, dir);
  assert.deepEqual(board.matches[0].players, [
    { alias: "Lee", scores: {} },
    { alias: "Mo", scores: { [week.start]: 420, [next]: 7 } },
  ]);
  assert.throws(() => matchups({ ...challenge, start: "2026-02-30" }, "host", today, dir));
  const once = matchups({ ...challenge, repeat: "once" }, "host", today, dir).focus;
  assert.throws(() => matchups({ ...sync, id: once }, "host", next, dir), /isn’t live/);
  assert.throws(() => matchups({ ...sync, id: once, total: -1 }, "host", today, dir), /total/);
});

test("route issues browser-scoped cookies, and independent browsers can join the same board", async t => {
  const dir = temporary(t);
  t.mock.method(process, "cwd", () => dir);
  const origin = "http://localhost:3000";
  const post = (body: object, cookie = "") => POST(new NextRequest(`${origin}/api/matchups`, {
    method: "POST", headers: { "content-type": "application/json", origin, host: "localhost:3000", cookie },
    body: JSON.stringify(body),
  }));
  const init = await post({ action: "read" });
  const first = init.headers.get("set-cookie")!;
  assert.match(first, /HttpOnly/);
  assert.equal((await post(challenge)).status, 403);
  const created = await post({ ...challenge, ...preset((await init.json()).today, "week") }, first.split(";")[0]);
  const { focus: id } = await created.json();
  assert.ok(id);
  const second = await post({ action: "read", invite: id });
  const joined = await post({ action: "join", id, alias: "Mo" }, second.headers.get("set-cookie")!.split(";")[0]);
  assert.equal((await joined.json()).matches[0].host, false);
  const result = await post({ action: "read" }, first.split(";")[0]);
  assert.equal((await result.json()).matches[0].players.length, 2);
});
