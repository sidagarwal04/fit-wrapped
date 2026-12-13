export const YEAR = 2026;
export const DAY = 86_400_000;
export const start = Date.UTC(YEAR, 0, 1);
export const end = Date.UTC(YEAR + 1, 0, 1);
export const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
// Activity dates are local YYYY-MM-DD keys. Use UTC arithmetic to keep those
// calendar dates unchanged across time zones and daylight saving transitions.
export const weekdayIndex = (date: Date) => (date.getUTCDay() + 6) % 7; // Monday = 0
export const weekStart = (date: Date) => date.getTime() - weekdayIndex(date) * DAY;
export function weekdayName(index: number, locale: string, weekday: "long" | "short" | "narrow") {
  const monday = Date.UTC(1970, 0, 5);
  return new Date(monday + index * DAY).toLocaleDateString(locale, { weekday, timeZone: "UTC" });
}
export const number = (n: number) => Math.round(n).toLocaleString("en-US");
export type Workout = {
  date: string; type: string; minutes: number;
  meters?: number; kcal?: number; steps?: number; time?: string;
};
export type Day = {
  date: string; steps: number; meters?: number; minutes?: number; kcal?: number;
  workouts?: Workout[]; missingSteps?: boolean;
};
export type Source = "Demo" | "Google Health" | "Google Health + Takeout" | "Takeout" | "Apple Health" | "Local";

export function dateLabel(date: string, options: Intl.DateTimeFormatOptions) {
  return new Date(date).toLocaleDateString("en-US", { ...options, timeZone: "UTC" });
}

export function summarize(input: Day[], range = { from: iso(start), to: iso(end - DAY) }) {
  const unique = new Map<string, Day>();
  for (const day of input) {
    const t = Date.parse(day.date);
    if (!Number.isFinite(t) || day.date < range.from || day.date > range.to || iso(t) !== day.date ||
        !Number.isSafeInteger(day.steps) || day.steps < 0) continue;
    unique.set(day.date, day);
  }
  const days = [...unique.values()].sort((a, b) => a.date.localeCompare(b.date));
  const months = Array<number>(12).fill(0);
  const calendarMonths = new Map<string, number>();
  const weekdays = Array<number>(7).fill(0);
  const counts = Array<number>(7).fill(0);
  let total = 0, meters = 0, distanceDays = 0, tenKDays = 0, streak = 0, longest = 0;
  let streakEnd = "";
  let best = days[0];
  days.forEach((day, i) => {
    const date = new Date(day.date);
    const weekday = weekdayIndex(date);
    if (!day.missingSteps) {
      total += day.steps;
      months[date.getUTCMonth()] += day.steps;
      const key = day.date.slice(0, 7);
      calendarMonths.set(key, (calendarMonths.get(key) ?? 0) + day.steps);
      weekdays[weekday] += day.steps;
      counts[weekday]++;
      if (best.missingSteps || day.steps > best.steps) best = day;
    }
    if (day.meters != null && Number.isFinite(day.meters) && day.meters >= 0) {
      meters += day.meters;
      distanceDays++;
    }
    if (!day.missingSteps && day.steps >= 10000) {
      tenKDays++;
      const consecutive = i && date.getTime() - Date.parse(days[i - 1].date) === DAY;
      streak = consecutive ? streak + 1 : 1;
      if (streak > longest) {
        longest = streak;
        streakEnd = day.date;
      }
    } else streak = 0;
  });
  const workouts = days.flatMap(day => day.workouts?.filter(w =>
    w.date === day.date && w.type.trim() && Number.isFinite(w.minutes) && w.minutes > 0
  ) ?? []);
  const sum = (field: "minutes" | "kcal") => {
    const values = days.flatMap(day => day[field] == null ? [] : [day[field]]);
    return values.length ? values.reduce((a,b) => a + b, 0) : undefined;
  };
  const minutes = sum("minutes"), kcal = sum("kcal");
  if (!(total || workouts.length || minutes || kcal || meters)) return null;
  const tracked = counts.reduce((a,b) => a + b, 0);
  const average = tracked ? Math.round(total / tracked) : 0;
  const means = weekdays.map((sum, i) => Math.round(sum / (counts[i] || 1)));
  const topDay = means.indexOf(Math.max(...means));
  const weekday = weekdayName(topDay, "en-US", "long");
  const topMonth = months.indexOf(Math.max(...months));
  const month = dateLabel(iso(Date.UTC(YEAR, topMonth)), { month: "long" });
  // The illustrated calendar can show the first tied month; a winner needs a comparison.
  const [peak, runnerUp] = [...calendarMonths].sort((a,b) => b[1] - a[1]);
  const peakMonth = peak ? { key:peak[0], steps:peak[1], uniqueBest:!!runnerUp && peak[1] > runnerUp[1] } : undefined;
  const weekend = counts[5] + counts[6];
  const personality = longest >= 14 ? "Streak Machine"
    : weekend && weekend < tracked && (weekdays[5] + weekdays[6]) / weekend > average * 1.25
      ? "Weekend Warrior" : average >= 10000 ? "Distance Hero"
      : average && best.steps >= average * 3 ? "Burst Runner" : "Steady Strider";
  const activities = new Map<string, number>();
  for (const {type} of workouts) activities.set(type, (activities.get(type) ?? 0) + 1);
  const top = [...activities].sort((a,b) => b[1] - a[1])[0];
  return { days, total, best, average, longest, streakEnd, tenKDays, peakMonth, meters, km: meters / 1000, tracked,
    workouts, top, minutes, kcal,
    distanceDays, month, months, topMonth, weekday, means, topDay, personality };
}

export type Recap = NonNullable<ReturnType<typeof summarize>>;

export function demoDays() {
  const days: Day[] = [];
  for (let i = 0; i < 365; i++) {
    const steps = i === 164 ? 32481 : Math.round(
      8300 + 3150 * Math.sin(i * 0.47) + 2200 * Math.cos(i * 0.078) +
      (i % 7 === 2 ? 4200 : 0) + (i > 270 && i < 304 ? 2900 : 0)
    );
    const date = iso(start + DAY * i);
    const type = ["Running", "Walking", "Cycling", "Strength", "Running", "Swimming", "Yoga"][i % 7];
    const duration = 22 + (i * 17) % 54;
    const speed = ({ Running: 171, Walking: 89, Cycling: 355, Swimming: 32 } as Record<string, number>)[type];
    const workout = i % 5 < 3 ? {
      date, type, minutes: duration, kcal: duration * (speed ? 8 : 5),
      meters: speed ? duration * (speed + (i % 7)) : undefined,
      time: i % 3 ? "07:30" : "18:15",
    } : null;
    days.push({ date, steps, meters: Math.max(workout?.meters ?? 0, steps * (0.73 + 0.03 * Math.cos(i))),
      workouts: workout ? [workout] : [], minutes: (workout?.minutes ?? 0) + 10 + i % 27,
      kcal: (workout?.kcal ?? 0) + Math.round(steps * .019) });
  }
  return days;
}

export function demoHistory() {
  const days = demoDays();
  const previous = days.map(day => {
    const date = "2025" + day.date.slice(4);
    return { ...day, date, steps: Math.round(day.steps * .84), meters: day.meters! * .84,
      workouts: day.workouts?.map(workout => ({ ...workout, date })) };
  });
  return [...previous, ...days];
}
