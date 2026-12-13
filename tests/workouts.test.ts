import { strict as assert } from "node:assert";
import test from "node:test";
import type { Day, Workout } from "../lib/recap";
import { sessions, workoutStats, workoutTrend } from "../lib/workouts";

const run: Workout = { date: "2024-02-28", type: "Running", minutes: 24, meters: 4000 };
const walk: Workout = { date: "2024-03-01", type: "Walking", minutes: 10, kcal: 50 };
const days: Day[] = [
  { date: run.date, steps: 8600, meters: 5900, kcal: 320, workouts: [run] },
  { date: walk.date, steps: 3800, workouts: [walk] },
];

test("only recorded sessions appear, newest first, without daily totals", () => {
  assert.deepEqual(sessions([{ date: run.date, steps: 9000, meters: 7000, minutes: 60 }]), []);
  const list = sessions(days);
  assert.deepEqual(list, [walk, run]);
  assert.deepEqual(workoutStats(list).meters, { value: 4000, samples: 1 });
  assert.deepEqual(workoutStats(list).kcal, { value: 50, samples: 1 });
  assert.equal(workoutStats(list).minutes.value, 34);
});

test("pace is distance-weighted and only uses sessions with positive distance", () => {
  const stats = workoutStats([run, { ...run, minutes: 5, meters: 1000 }, { ...run, meters: 0 }, walk]);
  assert.deepEqual(stats.pace, { value: 348, samples: 2 });
  assert.equal(stats.meters.samples, 3);
  const absent = workoutStats([{ ...walk, meters: NaN, kcal: -1 }]);
  assert.equal(absent.meters.value, undefined);
  assert.equal(absent.kcal.value, undefined);
  assert.equal(absent.pace.value, undefined);
  const zero = workoutStats([{ ...walk, meters: 0, kcal: 0 }]);
  assert.equal(zero.kcal.value, 0);
  assert.equal(zero.meters.value, 0);
  assert.equal(zero.pace.value, undefined);
});

test("daily chart preserves leap day gaps, same-day sessions and filtered extent", () => {
  const points = workoutTrend(days, [run, { ...run, minutes: 6, meters: 800 }]);
  assert.deepEqual(points.map(p => p.date), ["2024-02-28", "2024-02-29", "2024-03-01"]);
  assert.equal(points[0].stats?.minutes.value, 30);
  assert.equal(points[0].stats?.count.value, 2);
  assert.equal(points[1].stats, undefined);
  assert.equal(points[2].stats, undefined);
});

test("calendar buckets cross year boundaries and keep missing periods empty", () => {
  const first = { date: "2023-12-31", steps: 0 };
  const months = workoutTrend([first, ...days], sessions(days));
  assert.deepEqual(months.map(p => p.stats?.minutes.value), [undefined, undefined, 24, 10]);
  assert.equal(months[0].unit, "month");
  const years = workoutTrend([{ date: "2021-01-01", steps: 0 }, ...days], sessions(days));
  assert.equal(years[0].unit, "year");
  assert.deepEqual(years.map(p => p.stats?.count.value), [undefined, undefined, undefined, 2]);
});
