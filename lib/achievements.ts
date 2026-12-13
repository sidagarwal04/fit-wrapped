import type { Copy } from "./copy";
import { dateText, type Unit } from "./periods";
import { DAY, type Recap } from "./recap";

export type Achievement = {
  kind: "steps" | "streak" | "distance" | "workouts" | "month";
  title: string;
  detail: string;
};

// Highest earned tier only. Use the underlying totals, not rounded display values.
const stepTiers = [10_000_000, 5_000_000, 2_000_000, 1_000_000, 500_000, 250_000, 100_000, 50_000, 25_000, 10_000];
const workoutTiers = [1000, 500, 250, 100, 50, 25, 10, 5, 1];
// World Athletics standard road distances, in metres (not inferred race finishes).
const raceLengths = [42_195, 21_097.5, 10_000, 5_000];

export function achievements(data: Recap, unit: Unit, locale: string, t: Copy): Achievement[] {
  const earned: Achievement[] = [];
  const n = (value: number) => value.toLocaleString(locale, { maximumFractionDigits: 4 });
  const date = (value: string) => dateText(value, locale, { month:"short", day:"numeric", year:"numeric" });

  const steps = stepTiers.find(tier => data.total >= tier);
  if (steps) {
    let cumulative = 0;
    for (const day of data.days) {
      if (day.missingSteps) continue;
      cumulative += day.steps;
      if (cumulative >= steps) {
        earned.push({ kind:"steps", title:steps === 1_000_000 ? t.millionClub : t.stepClub.replace("{n}",n(steps)),
          detail:date(day.date) });
        break;
      }
    }
  }
  if (data.longest >= 2) {
    const end = new Date(data.streakEnd);
    const start = new Date(+end - (data.longest - 1) * DAY);
    const range = new Intl.DateTimeFormat(locale, { month:"short", day:"numeric", timeZone:"UTC",
      year:unit === "all" ? "numeric" : undefined }).formatRange(start,end);
    const duration = new Intl.NumberFormat(locale, { style:"unit", unit:"day", unitDisplay:"long" }).format(data.longest);
    earned.push({ kind:"streak", title:t.longestStreak, detail:`${duration} · ${range}` });
  }
  const length = raceLengths.find(meters => data.meters >= meters);
  if (length && Number.isFinite(data.meters)) {
    const title = length === 42_195 ? t.marathonEquivalent : length === 21_097.5 ? t.halfEquivalent : t.raceEquivalent;
    earned.push({ kind:"distance", title, detail:`${n(Math.floor(data.meters / length))} × ${n(length / 1000)} km` });
  }
  const workouts = workoutTiers.find(tier => data.workouts.length >= tier);
  if (workouts) {
    earned.push({ kind:"workouts", title:workouts === 1 ? t.workoutLogged : t.workoutClub.replace("{n}",n(workouts)),
      detail:date(data.workouts[workouts - 1].date) });
  }
  const peak = data.peakMonth;
  if ((unit === "year" || unit === "all") && peak?.uniqueBest) {
    const month = dateText(`${peak.key}-01`,locale,{ month:"short", year:"numeric" });
    earned.push({ kind:"month", title:t.peakSteps, detail:`${month} · ${n(peak.steps)}` });
  }
  return earned;
}
