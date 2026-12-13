import { validDate } from "./import-data";
import { DAY, iso, type Day, type Workout } from "./recap";

export function recorded(value?: number): value is number {
  return value != null && Number.isFinite(value) && value >= 0;
}

export function sessions(days: Day[]) {
  // Daily activity totals are not sessions and must never fill in session fields.
  return days.flatMap(day => day.workouts ?? []).filter(w =>
    validDate(w.date) && w.type.trim() && Number.isFinite(w.minutes) && w.minutes > 0,
  ).reverse();
}

export function workoutStats(workouts: Workout[]) {
  let minutes = 0, meters = 0, kcal = 0, pacedMinutes = 0;
  let distances = 0, energies = 0, paced = 0;
  for (const w of workouts) {
    minutes += w.minutes;
    if (recorded(w.meters)) {
      distances++;
      meters += w.meters;
      if (w.meters > 0) {
        paced++;
        pacedMinutes += w.minutes;
      }
    }
    if (recorded(w.kcal)) {
      energies++;
      kcal += w.kcal;
    }
  }
  const count = workouts.length;
  return {
    count: { value: count, samples: count },
    minutes: { value: minutes, samples: count },
    meters: { value: distances ? meters : undefined, samples: distances },
    kcal: { value: energies ? kcal : undefined, samples: energies },
    // Seconds per km, weighted by distance. Never include time from unmeasured sessions.
    pace: { value: paced ? pacedMinutes * 60_000 / meters : undefined, samples: paced },
  };
}

export type WorkoutMetric = keyof ReturnType<typeof workoutStats>;

export function workoutTrend(days: Day[], workouts: Workout[]) {
  if (!days.length) return [];
  const start = new Date(days[0].date);
  const end = new Date(days[days.length - 1].date);
  const months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth();
  const unit = end.getTime() - start.getTime() < 31 * DAY ? "day" : months < 36 ? "month" : "year";
  const keyLength = { day: 10, month: 7, year: 4 }[unit];
  const groups = new Map<string, Workout[]>();
  for (const w of workouts) {
    const key = w.date.slice(0, keyLength);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(w);
  }

  // Keep calendar spacing even when the import skips days. Empty slots have no value.
  if (unit !== "day") start.setUTCDate(1);
  if (unit === "year") start.setUTCMonth(0);
  const points = [];
  while (start <= end) {
    const date = iso(start.getTime());
    const group = groups.get(date.slice(0, keyLength));
    points.push({ date, unit, stats: group && workoutStats(group) });
    if (unit === "day") start.setUTCDate(start.getUTCDate() + 1);
    else if (unit === "month") start.setUTCMonth(start.getUTCMonth() + 1);
    else start.setUTCFullYear(start.getUTCFullYear() + 1);
  }
  return points;
}
