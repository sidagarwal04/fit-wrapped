import { validDate } from "./import-data";
import { iso, type Day, type Source } from "./recap";

// Google Health requests local calendar dates, not the UTC day at sign-in.
function localToday() {
  const now = new Date();
  return iso(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

function yearToDate(date: string, today: string) {
  return date.slice(0, 4) === today.slice(0, 4) && date <= today && validDate(date);
}

export type CoverageGap = { first: string; count: number; kind: "start" | "between" };

export function coverageGap(source: Source, days: Day[], today = localToday()): CoverageGap | undefined {
  if (source !== "Google Health" && source !== "Google Health + Takeout") return;
  // Even a zero-step or workout-only record counts. Don't infer a gap from
  // inactivity after the last record, partial months or days yet to come.
  const dates = new Set(days.map(day => day.date).filter(date => yearToDate(date, today)));
  if (!dates.size) return;
  const sorted = [...dates].sort();
  const months = new Set(sorted.map(date => Number(date.slice(5, 7))));
  const lastMonth = Number(sorted.at(-1)!.slice(5, 7));
  if (months.size === lastMonth) return;
  return { first: sorted[0], count: dates.size, kind: months.has(1) ? "between" : "start" };
}

// A day is the unit of recovery. Keep the whole existing record on overlap,
// including workouts and genuine zeroes, even across successive ZIP imports.
export function fitAdditions(existing: Day[], imported: Day[], today = localToday()) {
  const dates = new Set(existing.map(day => day.date));
  const added: Day[] = [];
  for (const day of imported) {
    if (dates.has(day.date) || !yearToDate(day.date, today)) continue;
    dates.add(day.date);
    added.push(day);
  }
  return added;
}

export function mergeFitDays(existing: Day[], imported: Day[], today = localToday()) {
  const additions = fitAdditions(existing, imported, today);
  if (!additions.length) return;
  return [...existing, ...additions].sort((a, b) => a.date.localeCompare(b.date));
}
