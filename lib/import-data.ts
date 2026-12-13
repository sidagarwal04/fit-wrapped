import type { Day, Workout } from "./recap";

export function metric(raw: unknown) {
  if (typeof raw !== "number" && !(typeof raw === "string" && raw.trim())) return;
  const value = Number(raw);
  if (Number.isFinite(value) && value >= 0) return value;
}

export function validDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const stamp = Date.parse(date);
  return Number.isFinite(stamp) && new Date(stamp).toISOString().startsWith(date);
}

// Normalize provider enums, never free-form notes or personalized workout titles.
export function activity(raw: string) {
  const name = raw.replace(/^HKWorkoutActivityType/, "").replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (/\b(run|running|jogging)\b/.test(name)) return "Running";
  if (/\b(walk|walking)\b/.test(name)) return "Walking";
  if (/\b(bike|biking|bicycling|cycling|spinning|handcycling)\b/.test(name)) return "Cycling";
  if (/\b(strength|weightlifting|weights|weight machines|weight training)\b/.test(name)) return "Strength";
  if (/\b(swim|swimming)\b/.test(name)) return "Swimming";
  if (/\byoga\b/.test(name)) return "Yoga";
  if (/hiit|high intensity interval/.test(name)) return "HIIT";
  if (/^(other|unknown|exercise type unspecified)$/.test(name) || !name) return "Other";
  return name.replace(/\b[a-z]/g, c => c.toUpperCase());
}

export function dayFor(days: Map<string, Day>, date: string): Day {
  let day = days.get(date);
  if (!day) {
    day = { date, steps: 0, missingSteps: true };
    days.set(date, day);
  }
  return day;
}

export function addWorkout(days: Map<string, Day>, workout: Workout) {
  const day = dayFor(days, workout.date);
  (day.workouts ??= []).push(workout);
}

export function sortedDays(days: Map<string, Day>) {
  const result = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  for (const day of result) {
    day.workouts?.sort((a, b) => (a.time ?? "").localeCompare(b.time ?? ""));
  }
  return result;
}
