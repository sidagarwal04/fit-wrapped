import { DAY, iso, type Day, type Workout } from "./recap";
import { activity, addWorkout, dayFor, metric, sortedDays } from "./import-data";

export const scope = "https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly";
const api = "https://health.googleapis.com/v4/users/me";
type Rollup = "steps" | "distance" | "active-minutes" | "active-energy-burned";
type CivilDate = { year: number; month: number; day: number };
type Point = {
  civilStartTime: { date: CivilDate };
  steps?: { countSum?: string };
  distance?: { millimetersSum?: string };
  activeMinutes?: { activeMinutesRollupByActivityLevel?: { activeMinutesSum?: string }[] };
  activeEnergyBurned?: { kcalSum?: number };
};
type Exercise = {
  interval: { startTime: string; endTime: string; startUtcOffset?: string };
  exerciseType: string;
  activeDuration?: string;
  metricsSummary?: { distanceMillimeters?: number; steps?: string };
};

export class HealthError extends Error {}

function civil(time: number) {
  const [year, month, day] = iso(time).split("-").map(Number);
  return { date: { year, month, day }, time: { hours: 0, minutes: 0, seconds: 0 } };
}

async function request(token: string, path: string, body?: object): Promise<{
  healthUserId?: string;
  nextPageToken?: string; rollupDataPoints?: Point[]; dataPoints?: { exercise?: Exercise }[];
}> {
  const res = await fetch(`${api}/${path}`, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const { error } = await res.json().catch(() => ({})) ?? {};
    if (error === "ACCOUNT_NOT_LINKED" || (Array.isArray(error?.details) &&
        error.details.some((detail: { reason?: string }) => detail?.reason === "ACCOUNT_NOT_LINKED"))) {
      throw new HealthError("unlinked");
    }
    if (res.status === 429) throw new HealthError("quota");
    if (res.status === 401 || res.status === 403) throw new HealthError("permission");
    throw new HealthError("api");
  }
  return res.status === 204 ? {} : res.json();
}

// https://developers.google.com/health/reference/rest/v4/users.dataTypes.dataPoints/dailyRollUp
async function rollup(token: string, type: Rollup, start: number, until: number) {
  const size = (type === "active-minutes" ? 14 : 90) * DAY;
  const points: Point[] = [];
  for (let from = start; from < until; from += size) {
    const range = { start: civil(from), end: civil(Math.min(until, from + size)) };
    let pageToken: string | undefined;
    do {
      const page = await request(token, `dataTypes/${type}/dataPoints:dailyRollUp`, {
        range, windowSizeDays: 1, pageToken,
      });
      points.push(...page.rollupDataPoints ?? []);
      pageToken = page.nextPageToken;
    } while (pageToken);
  }
  return points;
}

function seconds(duration?: string) {
  if (duration && /^-?\d+(\.\d+)?s$/.test(duration)) return Number(duration.slice(0, -1));
}

// Use Google's reconciled sessions so two devices recording the same run count once.
async function exercises(token: string, start: number, until: number) {
  const workouts: Workout[] = [];
  for (let from = start; from < until; from += 90 * DAY) {
    const to = Math.min(from + 90 * DAY, until);
    const field = "exercise.interval.civil_start_time";
    const params = new URLSearchParams({ filter: `${field} >= "${iso(from)}T00:00:00" AND ${field} < "${iso(to)}T00:00:00"` });
    for (;;) {
      const page = await request(token, `dataTypes/exercise/dataPoints:reconcile?${params}`);
      for (const { exercise } of page.dataPoints ?? []) {
        if (!exercise?.interval || !exercise.exerciseType) continue;
        const { startTime, endTime, startUtcOffset } = exercise.interval;
        const stamp = Date.parse(startTime);
        const local = stamp + (seconds(startUtcOffset) ?? 0) * 1000;
        const duration = seconds(exercise.activeDuration) ?? (Date.parse(endTime) - stamp) / 1000;
        if (!(local >= from && local < to && duration > 0 && Number.isFinite(duration))) continue;
        const workout: Workout = {
          date: iso(local), time: new Date(local).toISOString().slice(11, 16),
          type: activity(exercise.exerciseType), minutes: duration / 60,
        };
        const distance = metric(exercise.metricsSummary?.distanceMillimeters);
        const steps = metric(exercise.metricsSummary?.steps);
        if (distance != null) workout.meters = distance / 1000;
        if (steps != null) workout.steps = steps;
        // metricsSummary.caloriesKcal includes resting energy, unlike active-energy-burned.
        workouts.push(workout);
      }
      if (!page.nextPageToken) break;
      params.set("pageToken", page.nextPageToken);
    }
  }
  return workouts;
}

// Avoid presenting partial yearly totals when an optional stream is unavailable.
async function optional<T>(stream: Promise<T[]>): Promise<T[]> {
  try {
    return await stream;
  } catch (error) {
    if (error instanceof HealthError || error instanceof TypeError || error instanceof DOMException) return [];
    throw error;
  }
}

export async function fetchYearToDate(token: string, timezoneOffset = 0, matches?: (healthUserId: string) => boolean) {
  // Google uses civil dates. Shift once to the browser's local clock, then use UTC date math.
  const offset = Number.isInteger(timezoneOffset) && Math.abs(timezoneOffset) <= 840 ? timezoneOffset : 0;
  const localNow = Date.now() - offset * 60_000;
  const start = Date.UTC(new Date(localNow).getUTCFullYear(), 0, 1);
  const until = (Math.floor(localNow / DAY) + 1) * DAY;

  // OAuth can succeed without a Health profile. Verify linkage before starting
  // any parallel activity requests. The ID stays on the server.
  const identity = await request(token, "identity");
  if (typeof identity.healthUserId !== "string" || !identity.healthUserId) throw new HealthError("api");
  if (matches && !matches(identity.healthUserId)) throw new HealthError("permission");

  // Three concurrent lanes for the shorter 14-day active-minutes windows.
  const minutes = [0, 126, 252].map(offset =>
    rollup(token, "active-minutes", start + offset * DAY, Math.min(until, start + (offset + 126) * DAY)));
  const [steps, distance, energy, active, workouts] = await Promise.all([
    rollup(token, "steps", start, until),
    optional(rollup(token, "distance", start, until)),
    optional(rollup(token, "active-energy-burned", start, until)),
    optional(Promise.all(minutes).then(groups => groups.flat())),
    optional(exercises(token, start, until)),
  ]);
  const days = new Map<string, Day>();
  for (const p of [...steps, ...distance, ...energy, ...active]) {
    if (!p.civilStartTime?.date) continue;
    const { year, month, day } = p.civilStartTime.date;
    const stamp = Date.UTC(year, month - 1, day);
    if (!(stamp >= start && stamp < until)) continue;
    const date = iso(stamp);
    if (p.steps) {
      const count = metric(p.steps.countSum ?? 0);
      if (count != null && Number.isSafeInteger(count)) {
        const day = dayFor(days, date);
        day.steps = count;
        delete day.missingSteps;
      }
    }
    if (p.distance) dayFor(days, date).meters = Number(p.distance.millimetersSum ?? 0) / 1000;
    if (p.activeEnergyBurned) dayFor(days, date).kcal = p.activeEnergyBurned.kcalSum ?? 0;
    if (p.activeMinutes) {
      const levels = p.activeMinutes.activeMinutesRollupByActivityLevel ?? [];
      dayFor(days, date).minutes = levels.reduce((sum, v) => sum + Number(v.activeMinutesSum ?? 0), 0);
    }
  }
  for (const workout of workouts) addWorkout(days, workout);
  return { days: sortedDays(days), healthUserId: identity.healthUserId };
}
