import { strict as assert } from "node:assert";
import test from "node:test";
import type { Day, Workout } from "../lib/recap";
import { sessions, workoutDistanceFormatter, workoutHistory, workoutStats, workoutTrend } from "../lib/workouts";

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

test("history combines by recorded day and activity, keeping original sessions and order", () => {
  const morning = { ...walk, time: "00:01", minutes: 69, meters: 872.4, steps: 1402, kcal: 80 };
  const midday = { ...run, date: walk.date, time: "12:00" };
  const evening = { ...walk, time: "23:59", minutes: 97, meters: 570.6, steps: 1031, kcal: 70 };
  const next = { ...morning, date: "2024-03-02" };
  const source = [
    { date: walk.date, steps: 9999, workouts: [morning, midday, evening] },
    { date: next.date, steps: 8888, workouts: [next] },
  ];
  const original = structuredClone(source);
  const entries = workoutHistory(source);
  assert.deepEqual(entries.map(e => [e.date, e.type, e.time]), [
    [next.date, "Walking", "00:01"],
    [walk.date, "Walking", undefined],
    [walk.date, "Running", "12:00"],
  ]);
  const walks = entries[1].workouts;
  assert.deepEqual(walks, [evening, morning]);
  assert.deepEqual(workoutStats(walks), {
    count: { value: 2, samples: 2 },
    minutes: { value: 166, samples: 2 },
    meters: { value: 1443, samples: 2 },
    steps: { value: 2433, samples: 2 },
    kcal: { value: 150, samples: 2 },
    pace: { value: 166 * 60_000 / 1443, samples: 2 },
  });
  assert.deepEqual(source, original);
  assert.equal(workoutStats(sessions(source)).count.value, 4);
});

test("group coverage distinguishes absent data from zero and excludes unpaired time from pace", () => {
  const [entry] = workoutHistory([{ date: run.date, steps: 9000, workouts: [
    run,
    { ...run, minutes: 6.5, meters: 1000, steps: 0 },
    { ...run, minutes: 5, meters: 0, steps: -1, kcal: NaN },
    { ...run, minutes: 10, meters: undefined },
    { ...run, minutes: 0 },
    { ...run, minutes: NaN },
  ] }]);
  const stats = workoutStats(entry.workouts);
  assert.equal(stats.count.value, 4);
  assert.equal(stats.minutes.value, 45.5);
  assert.deepEqual(stats.meters, { value: 5000, samples: 3 });
  assert.deepEqual(stats.pace, { value: 366, samples: 2 });
  assert.deepEqual(stats.steps, { value: 0, samples: 1 });
  assert.deepEqual(stats.kcal, { value: undefined, samples: 0 });
});

test("workout distances always use localized kilometers, including zero and short distances", () => {
  const km = workoutDistanceFormatter("en");
  assert.equal(km(0), "0 km");
  assert.equal(km(0.1), "<0.001 km");
  assert.equal(km(570.6), "0.571 km");
  assert.equal(km(1443), "1.443 km");
  for (const locale of ["cs", "de", "es", "fr", "it", "ja", "ko", "nl", "pt", "ru"]) {
    const expected = new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(0.571);
    assert.equal(workoutDistanceFormatter(locale)(570.6).replace(/\s/g, ""), expected + (locale === "ru" ? "км" : "km"));
  }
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
