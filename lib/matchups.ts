import { DAY, iso, type Day, type Source } from "./recap";

export const metrics = {
  steps: "Steps", distance: "Distance", minutes: "Active minutes", streak: "10k streak",
};
export type Metric = keyof typeof metrics;
export type Repeat = "once" | "weekly" | "monthly";
export type Period = { start: string; end: string };
export type Schedule = Period & { repeat: Repeat };
export type Challenge = Schedule & { id: string; name: string; metric: Metric };
export type Player = { alias: string; scores: Record<string, number> };
export type Match = Challenge & { me: string; host: boolean; players: Player[] };
export type Dashboard = {
  today: string;
  matches: Match[];
  invitation?: Challenge & { count: number };
  invalidInvite?: boolean;
  focus?: string;
};
export const capacity = 11;

export function validDate(value: unknown): value is string {
  return typeof value === "string" && /^20\d\d-\d\d-\d\d$/.test(value)
    && Number.isFinite(Date.parse(value)) && iso(Date.parse(value)) === value;
}

export function preset(today: string, unit: "week" | "month"): Period {
  const d = new Date(today);
  const start = unit === "week"
    ? iso(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY)
    : today.slice(0, 8) + "01";
  return round({ start, end: start, repeat: unit === "week" ? "weekly" : "monthly" }, 0);
}

// Anchor each boundary to the original start, so Jan 31 → Feb 28 → Mar 31.
function boundary(start: string, repeat: Repeat, index: number) {
  const d = new Date(start);
  if (repeat === "weekly") return d.getTime() + index * 7 * DAY;
  const y = d.getUTCFullYear(), m = d.getUTCMonth() + index;
  return Math.min(Date.UTC(y, m, d.getUTCDate()), Date.UTC(y, m + 1, 0));
}

export function round({ start, end, repeat }: Schedule, index: number): Period {
  if (repeat === "once") return { start, end };
  return {
    start: iso(boundary(start, repeat, index)),
    end: iso(boundary(start, repeat, index + 1) - DAY),
  };
}

export function currentIndex({ start, repeat }: Schedule, today: string) {
  if (repeat === "once" || today <= start) return 0;
  if (repeat === "weekly") return Math.floor((Date.parse(today) - Date.parse(start)) / (7 * DAY));
  const a = new Date(start), b = new Date(today);
  const months = (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + b.getUTCMonth() - a.getUTCMonth();
  return months - Number(boundary(start, repeat, months) > b.getTime());
}

// This calculation stays in the browser. A missing metric is not a zero score.
export function aggregate(days: Day[], source: Source, metric: Metric, period: Period, today: string) {
  if (source === "Demo" || today < period.start || today > period.end) return null;
  const values = new Map<string, number>();
  for (const day of days) {
    if (!validDate(day.date) || day.date < period.start || day.date > today) continue;
    const value = metric === "distance" ? day.meters : metric === "minutes" ? day.minutes
      : day.missingSteps ? undefined : day.steps;
    if (value != null && Number.isFinite(value) && value >= 0) values.set(day.date, value);
  }
  if (!values.size) return null;
  if (metric !== "streak") return Math.round([...values.values()].reduce((sum, n) => sum + n, 0));
  let longest = 0, run = 0, last = 0;
  for (const [date, steps] of [...values].sort(([a], [b]) => a.localeCompare(b))) {
    const time = Date.parse(date);
    run = steps < 10_000 ? 0 : time - last === DAY ? run + 1 : 1;
    longest = Math.max(longest, run);
    last = time;
  }
  return longest;
}

export function standings(players: Player[], start: string) {
  const sorted = players.map(p => ({ alias: p.alias, total: p.scores[start] ?? null }))
    .sort((a, b) => (b.total ?? -1) - (a.total ?? -1));
  let rank = 0;
  return sorted.map(({ alias, total }, i) => {
    if (total !== sorted[i - 1]?.total) rank = i + 1;
    return {
      alias, total, rank: total === null ? null : rank,
      gap: total === null ? null : sorted[0].total! - total,
    };
  });
}
