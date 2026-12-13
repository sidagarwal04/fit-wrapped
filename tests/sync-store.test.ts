import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { strToU8, zipSync } from "fflate";
import { createSyncStore } from "../lib/sync-store";
import { readTakeout } from "../lib/takeout";

const master = Buffer.alloc(32, 42);
const sub = "synthetic-account";
const today = "2024-12-31";
const day = { date: "2024-02-29", steps: 0 };
const run = { date: day.date, type: "Running", time: "07:00", minutes: 12.5 };

function fixture() {
  const rows = new Map<string, { data: string; etag?: string }>();
  const blobs = {
    async getWithMetadata(key: string) { return rows.get(key) ?? null; },
    async set(key: string, data: string, condition: { onlyIfNew: true } | { onlyIfMatch: string }) {
      if ("onlyIfNew" in condition) {
        assert.equal(condition.onlyIfNew, true);
        if (rows.has(key)) return { modified: false };
      } else {
        assert.ok(condition.onlyIfMatch);
        if (rows.get(key)?.etag !== condition.onlyIfMatch) return { modified: false };
      }
      // Content-based ETags catch accidental reuse of a constant tombstone.
      const etag = createHash("sha256").update(data).digest("hex");
      rows.set(key, { data, etag });
      return { modified: true, etag };
    },
  };
  return { rows, blobs, ...createSyncStore(master, blobs) };
}

test("normalized Takeout round-trips encrypted, isolated by subject and master without account metadata", async () => {
  const days = readTakeout(zipSync({
    "Fit/Daily activity metrics.csv": strToU8(
      "Date,Step count,Distance (m),Move minutes,Active calories (kcal)\n2024-02-29,0,12.5,7.1,15.2"),
    "Fit/All Sessions/sessions.json": strToU8(JSON.stringify([
      { startTime: "2024-02-29T07:00:00Z", activityType: 115, duration: "750s",
        aggregate: [{ metricName: "com.google.step_count.delta", intValue: 83 }] },
      { startTime: "2024-03-01T23:59:00Z", fitnessActivity: "HIIT", duration: "15s" },
    ])),
  }), true);
  assert.equal(days[0].workouts?.[0].type, "Interval Training");
  assert.equal(days[1].missingSteps, true);
  const { read, save, rows, blobs } = fixture();
  const first = await read(sub, today);
  const other = await read("other", today);
  assert.deepEqual(first.days, []);
  assert.equal(first.hasHistory, false);
  assert.notEqual(first.version, other.version);
  assert.equal(rows.size, 0);
  await assert.rejects(save("other", today, first.version, days), /Stale/);
  await save(sub, today, first.version, days);
  const [[key, blob]] = rows;
  assert.match(key, /^[a-f0-9]{64}$/);
  assert.doesNotMatch(JSON.stringify([...rows]), /synthetic-account|2024-02-29|Interval Training/);
  assert.doesNotMatch(Buffer.from(blob.data, "base64url").toString(), /2024-02-29|Interval Training|steps/);
  const saved = await createSyncStore(master, blobs).read(sub, today);
  assert.deepEqual(saved.days, days);
  assert.ok(saved.hasHistory);
  assert.notEqual(saved.version, first.version);
  assert.deepEqual(await read("other", today), other);
  assert.equal((await createSyncStore(Buffer.alloc(32, 7), blobs).read(sub, today)).hasHistory, false);
  await save(sub, today, saved.version, days);
  assert.notEqual(rows.get(key)?.data, blob.data);
  await save("other", today, other.version, [day]);
  assert.equal(rows.size, 2);
  const otherKey = [...rows.keys()].find(k => k !== key)!;
  rows.set(otherKey, blob);
  await assert.rejects(read("other", today));
});

test("additive saves preserve whole existing dates; rollover hides history until replaced or removed", async () => {
  const { read, save, remove, rows } = fixture();
  const prior = { ...day, workouts: [run] };
  const jan = { date: "2024-01-01", steps: 1234 };
  await save(sub, today, (await read(sub, today)).version, [prior]);
  const before = await read(sub, jan.date);
  assert.deepEqual(before.days, []);
  await save(sub, jan.date, before.version, [jan]);
  await save(sub, today, (await read(sub, today)).version, [{ ...day, steps: 900 }]);
  assert.deepEqual((await read(sub, today)).days, [jan, prior]);
  const next = { date: "2025-01-01", steps: 456 };
  const rollover = await read(sub, next.date);
  assert.ok(rollover.hasHistory);
  assert.deepEqual(rollover.days, []);
  await save(sub, next.date, rollover.version, [next]);
  assert.deepEqual((await read(sub, next.date)).days, [next]);
  assert.deepEqual((await read(sub, today)).days, []);
  const later = await read(sub, "2026-01-01");
  await assert.rejects(save(sub, today, later.version, [day]), /Stale/);
  await remove(sub, later.version);
  assert.equal((await read(sub, next.date)).hasHistory, false);
  assert.equal(rows.size, 1);
});

test("conditional creates and updates accept one winner, reject stale saves and deletes", async () => {
  const { read, save, remove } = fixture();
  for (const date of ["2024-01-01", "2024-01-02"]) {
    const { version } = await read(sub, today);
    const results = await Promise.allSettled([1, 2].map(steps => save(sub, today, version, [{ date, steps }])));
    assert.equal(results.filter(result => result.status === "fulfilled").length, 1);
    const loser = results.find(result => result.status === "rejected");
    assert.match(loser?.reason.message, /Stale/);
    await assert.rejects(remove(sub, version), /Stale/);
    await assert.rejects(save(sub, today, version, [day]), /Stale/);
  }
  assert.equal((await read(sub, today)).days.length, 2);
});

test("random zero-record tombstones defeat pending writes even to previously absent accounts", async () => {
  const { read, save, remove, rows, blobs } = fixture();
  const empty = await read(sub, today);
  let previous: string | undefined;
  for (const existing of [false, true, false]) {
    if (existing) await save(sub, today, (await read(sub, today)).version, [day]);
    const { version } = await read(sub, today);
    const delayed = createSyncStore(master, {
      ...blobs,
      async set(key, data, condition) {
        await remove(sub, version); // Delete after the writer's read, before its conditional set.
        return blobs.set(key, data, condition);
      },
    });
    await assert.rejects(delayed.save(sub, today, version, [day]), /Stale/);
    await assert.rejects(save(sub, today, empty.version, [day]), /Stale/);
    const cleared = await read(sub, today);
    assert.deepEqual(cleared.days, []);
    assert.equal(cleared.hasHistory, false);
    assert.notEqual(cleared.version, version);
    const [{ data }] = rows.values();
    assert.equal(Buffer.from(data, "base64url").length, 12 + 2 + 16);
    assert.notEqual(data, previous);
    previous = data;
  }
});

test("tampered ciphertext, missing ETags and storage errors never become empty successful reads or writes", async () => {
  const { read, save, rows, blobs } = fixture();
  await save(sub, today, (await read(sub, today)).version, [day]);
  const { version } = await read(sub, today);
  const [[key, blob]] = rows;
  const raw = Buffer.from(blob.data, "base64url");
  for (const i of [0, 12, raw.length - 1]) {
    const bytes = Buffer.from(raw);
    bytes[i] ^= 1;
    rows.set(key, { ...blob, data: bytes.toString("base64url") });
    await assert.rejects(read(sub, today));
    await assert.rejects(save(sub, today, version, [day]));
  }
  rows.set(key, { data: blob.data });
  await assert.rejects(read(sub, today), /ETag/);
  await assert.rejects(save(sub, today, version, [day]), /ETag/);
  rows.set(key, blob);
  const offline = async () => { throw new Error("offline"); };
  await assert.rejects(createSyncStore(master, { ...blobs, getWithMetadata: offline }).read(sub, today), /offline/);
  await assert.rejects(createSyncStore(master, { ...blobs, set: offline }).remove(sub, version), /offline/);
  assert.equal(rows.get(key), blob);
});

test("rejects invalid dates, non-Takeout fields, arbitrary labels, malformed or unbounded metrics and sessions", async () => {
  const { read, save, rows, blobs } = fixture();
  assert.throws(() => createSyncStore(Buffer.alloc(31), blobs));
  await assert.rejects(read("", today));
  await assert.rejects(read(sub, "2024-02-30"));
  const { version } = await read(sub, today);
  for (const bad of [
    null, {}, [], [null], [day, day], [{ date: today }], [{ ...day, date: "2024-02-30" }],
    [{ ...day, date: "2023-12-31" }], [{ ...day, date: "2025-01-01" }], [{ ...day, date: [day.date] }],
    ...[{ steps: -1 }, { steps: 1.1 }, { steps: "1" }, { steps: 1e12 }, { kcal: null }, { meters: NaN },
      { minutes: Infinity }, { minutes: 1441 }, { missingSteps: false }, { missingSteps: true },
      { steps: 1, missingSteps: true, minutes: 2 }, { email: "private" }, { workouts: [] }, { workouts: {} },
      { workouts: Array(129).fill(run) }].map(extra => [{ ...day, ...extra }]),
    ...[{ date: today }, { time: undefined }, { time: "24:00" }, { time: "10:60" }, { time: "8:00" },
      { minutes: 0 }, { steps: 1.25 }, { meters: -1 }, { kcal: 2 }, { type: "Private Name" },
      { type: "x".repeat(1000) }, { type: ["Running"] }, { notes: "private" }]
      .map(extra => [{ ...day, workouts: [{ ...run, ...extra }] }]),
  ]) await assert.rejects(save(sub, today, version, bad), /Invalid/);
  await assert.rejects(save(sub, "2024-02-28", version, [day]), /Invalid/);
  assert.equal(rows.size, 0);
});

test("512 KiB cap applies to incoming and merged days before writing", async () => {
  const { read, save } = fixture();
  const days = Array.from({ length: 100 }, (_, i) => {
    const date = new Date(Date.UTC(2024, 0, i + 1)).toISOString().slice(0, 10);
    return { date, steps: 0, workouts: Array(80).fill({ ...run, date }) };
  });
  const { version } = await read(sub, today);
  assert.ok(Buffer.byteLength(JSON.stringify(days)) > 512 * 1024);
  await assert.rejects(save(sub, today, version, days), /Invalid/);
  await save(sub, today, version, days.slice(0, 50));
  const saved = await read(sub, today);
  await assert.rejects(save(sub, today, saved.version, days.slice(50)), /Invalid/);
  assert.equal((await read(sub, today)).version, saved.version);
});
