import test from "node:test";
import assert from "node:assert/strict";
import { zipSync, strToU8 } from "fflate";
import { summarize, demoDays } from "../lib/recap";
import { readTakeout } from "../lib/takeout";

test("streaks cross month boundaries but never missing dates or duplicate days", () => {
  const data = summarize([
    { date: "2025-12-31", steps: 90000 },
    { date: "2026-02-01", steps: 14000 },
    { date: "2026-02-01", steps: 14000 },
    { date: "2026-01-31", steps: 10000 },
    { date: "2026-02-03", steps: 11000 },
    { date: "2026-02-04", steps: 0 },
    { date: "2026-02-30", steps: 99999 },
    { date: "2027-01-01", steps: 50000 },
  ])!;
  assert.equal(data.total, 35000);
  assert.equal(data.average, 8750);
  assert.equal(data.tenKDays, 3);
  assert.equal(data.longest, 2);
  assert.equal(data.month, "February");
  assert.equal(data.weekday, "Sunday");
  assert.equal(data.km, 0);
});

test("demo is deterministic and empty or invalid data never substitutes sample stats", () => {
  assert.equal(summarize([]), null);
  assert.equal(summarize([{ date: "2026-08-01", steps: -20 }]), null);
  const data = summarize(demoDays())!;
  assert.equal(data.days.length, 365);
  assert.equal(data.best.steps, 32481);
  assert.equal(data.best.date, "2026-06-14");
});

test("Takeout ZIP and CSV agree, ignore unrelated files and skip missing step values", () => {
  const csv = strToU8("\uFEFFDate,Step count,Distance (m),Extra\r\n2026-05-01,2100,1222.5,\"a,b\"\r\n2026-05-02,,180,x\r\n2026-05-03,15,,x");
  const zip = zipSync({
    "Takeout/Fit/Daily activity metrics/Daily activity metrics.csv": csv,
    "Takeout/Fit/Daily activity metrics/2026-05-01.csv": strToU8("ignored"),
  });
  const days = readTakeout(zip, true);
  assert.deepEqual(days, readTakeout(csv, false));
  assert.equal(days.length, 2);
  assert.equal(summarize(days)?.km, 1.2225);
  assert.equal(summarize(days)?.distanceDays, 1);
  assert.throws(() => readTakeout(strToU8("Date,Calories\n2026-01-01,1234"), false));
  assert.throws(() => readTakeout(zipSync({ "file.csv": csv }), true));
});
