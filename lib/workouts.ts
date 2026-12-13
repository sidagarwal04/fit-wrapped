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
  let minutes = 0, meters = 0, kcal = 0, steps = 0, pacedMinutes = 0;
  let distances = 0, energies = 0, stepSamples = 0, paced = 0;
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
    if (recorded(w.steps)) {
      stepSamples++;
      steps += w.steps;
    }
  }
  const count = workouts.length;
  return {
    count: { value: count, samples: count },
    minutes: { value: minutes, samples: count },
    meters: { value: distances ? meters : undefined, samples: distances },
    kcal: { value: energies ? kcal : undefined, samples: energies },
    steps: { value: stepSamples ? steps : undefined, samples: stepSamples },
    // Seconds per km, weighted by distance. Never include time from unmeasured sessions.
    pace: { value: paced ? pacedMinutes * 60_000 / meters : undefined, samples: paced },
  };
}

export type WorkoutMetric = keyof ReturnType<typeof workoutStats>;

export function workoutHistory(days: Day[]) {
  // The imported date is local. Keep newest-first order and the original sessions
  // for search, overview counts, and averages; a daily row isn't a new session.
  const groups = new Map<string, Workout[]>();
  for (const w of sessions(days)) {
    const key = `${w.date}:${w.type}`;
    const group = groups.get(key);
    if (group) group.push(w);
    else groups.set(key, [w]);
  }
  return Array.from(groups, ([key, workouts]) => {
    const { date, type, time } = workouts[0];
    return { key, date, type, time: workouts.length === 1 ? time : undefined, workouts };
  });
}

export function workoutDistanceFormatter(locale: string) {
  const km = new Intl.NumberFormat(locale, {
    style: "unit", unit: "kilometer", maximumFractionDigits: 3,
  }).format;
  return (meters: number) => meters > 0 && meters < 1 ? `<${km(0.001)}` : km(meters / 1000);
}

export function workoutTrend(days: Day[], workouts: Workout[], week?: { from: string; to: string }) {
  if (!days.length) return [];
  const start = new Date(week?.from ?? days[0].date);
  const end = new Date(week?.to ?? days[days.length - 1].date);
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
