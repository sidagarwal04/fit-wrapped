import { strict as assert } from "node:assert";
import test from "node:test";
import {
  daysInMonth, demoGoals, goalValue, maxFileBytes, maxGoals, mergeGoals, parseGoals, serializeGoals,
  type Goal, type Metric,
} from "../lib/goals";
import type { Day } from "../lib/recap";

const month = "2024-02";
const goal: Goal = { month, metric: "steps", target: 200000 };
const cycling: Goal = { month, metric: "type", workoutType: "Cycling", target: 12 };
const days: Day[] = [
  { date: "2024-01-31", steps: 1, meters: 1, minutes: 1 },
  { date: "2024-02-01", steps: 2000, meters: 1609.344, minutes: 60, workouts: [
    { date: "2024-02-01", type: "OutdoorRun", minutes: 15, meters: 1400 },
    { date: "2024-02-01", type: "cycling", minutes: 30 },
  ] },
  { date: "2024-02-29", steps: 100, minutes: 30, workouts: [
    { date: "2024-02-29", type: "TRAIL_RUNNING", minutes: 15 },
    { date: "2024-02-29", type: "Crunches", minutes: 5 },
  ] },
  { date: "2024-03-01", steps: 1, meters: 1, minutes: 1 },
];

test("calendar totals use daily values without double-counting workouts", () => {
  assert.equal(daysInMonth(month), 29);
  assert.equal(daysInMonth("2025-02"), 28);
  assert.equal(daysInMonth("2026-12"), 31);
  const value = (metric: Metric) => goalValue({ ...goal, metric }, days);
  assert.equal(value("steps"), 2100);
  assert.equal(value("miles"), 1);
  assert.equal(value("km"), 1.609344);
  assert.equal(value("hours"), 1.5);
  assert.equal(value("workouts"), 4);
  assert.equal(value("runs"), 2);
  assert.equal(goalValue(cycling, days), 1);
  assert.equal(goalValue({ ...cycling, workoutType: "Yoga" }, days), 0);
});

test("missing measures, zeroes and unavailable months stay distinct", () => {
  const missing: Day = { date: "2024-02-14", steps: 0, missingSteps: true, meters: NaN, minutes: -5 };
  const zero: Day = { date: missing.date, steps: 0, meters: 0, minutes: 0, workouts: [] };
  for (const metric of ["steps", "km", "hours", "workouts", "runs"] as const) {
    assert.equal(goalValue({ ...goal, metric }, [missing]), null);
    assert.equal(goalValue({ ...goal, metric }, [zero]), 0);
  }
  assert.equal(goalValue({ ...goal, month: "2025-02" }, days), null);
  assert.deepEqual(demoGoals([days[0]]).map(g => g.metric), ["steps", "km", "hours"]);
});

test("goal file round-trips only targets and merges by month and activity", () => {
  const extra = { ...goal, days, steps: 4100, source: "Takeout" };
  const incoming = parseGoals(serializeGoals([extra, cycling]));
  assert.deepEqual(incoming, [goal, cycling]);
  const otherMonth = { ...goal, month: "2026-01" };
  const current = [otherMonth, { ...cycling, workoutType: "CYCLING", target: 6 }];
  assert.deepEqual(mergeGoals(current, incoming), [otherMonth, cycling, goal]);
  assert.deepEqual(parseGoals(serializeGoals([])), []);
});

test("portable targets preserve fractional distance and time, but not fractional counts", () => {
  const fractional: Goal[] = [
    { month, metric: "km", target: 42.19 },
    { month, metric: "hours", target: 12.5 },
    { month, metric: "miles", target: 3.1 },
  ];
  assert.deepEqual(parseGoals(serializeGoals(fractional)), fractional);
  assert.throws(() => parseGoals(serializeGoals([{ ...cycling, target: 1.5 }])));
});

test("reject invalid files atomically, including duplicates and activity payloads", () => {
  for (const invalid of [
    null, {}, { ...goal, month: "2024-13" }, { ...goal, month: "2024-2" },
    { ...goal, metric: "speed" }, { ...goal, target: 0 }, { ...goal, target: 1.1 },
    { ...goal, metric: "km", target: 0.001 }, { ...goal, target: "3" },
    { ...goal, days }, { ...goal, metric: "type" }, { ...cycling, workoutType: " " },
    { ...cycling, workoutType: "x".repeat(81) }, { ...cycling, workoutType: "Bike\nride" },
  ]) {
    assert.throws(() => parseGoals(JSON.stringify({ version: 1, goals: [cycling, invalid] })));
  }
  assert.throws(() => parseGoals("not json"));
  assert.throws(() => parseGoals(serializeGoals([]).padEnd(maxFileBytes + 1)));
  assert.throws(() => parseGoals(JSON.stringify({ version: 2, goals: [] })));
  assert.throws(() => parseGoals(JSON.stringify({ version: 1, goals: [], days })));
  assert.throws(() => parseGoals(serializeGoals(Array(maxGoals + 1).fill(goal))));
  assert.throws(() => parseGoals(serializeGoals([cycling, { ...cycling, workoutType: "cycling" }])));
});
