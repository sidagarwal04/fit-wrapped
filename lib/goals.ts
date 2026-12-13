import type { Day } from "./recap";

export const metrics = ["steps", "km", "miles", "hours", "workouts", "runs", "type"] as const;
export type Metric = (typeof metrics)[number];
export type Goal = { month: string; metric: Metric; target: number; workoutType?: string };
export const maxGoals = 500;
export const maxFileBytes = 512 * 1024;

export function validMonth(month: string) {
  return /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month);
}

export function daysInMonth(month: string) {
  const [year, index] = month.split("-").map(Number);
  return new Date(Date.UTC(year, index, 0)).getUTCDate();
}

export function isCount(metric: Metric) {
  return metric !== "km" && metric !== "miles" && metric !== "hours";
}

export function validTarget(metric: Metric, target: number) {
  return Number.isFinite(target) && target > 0 && target <= 1e9 &&
    (isCount(metric) ? Number.isInteger(target) : Number(target.toFixed(2)) === target);
}

export function validType(type: string) {
  return type.length > 0 && type.length <= 80 && type === type.trim() && !/[\p{Cc}\p{Cf}]/u.test(type);
}

function normalize(type: string) {
  return type.trim().normalize("NFC").toLowerCase();
}

function isRun(type: string) {
  const words = type.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]/g, " ");
  return /\b(run|running|jog|jogging)\b/i.test(words);
}

// A missing observation is not a recorded zero. Only count a day's aggregate
// once; session distances and durations may already be included in it.
export function goalValue(goal: Goal, days: Day[]): number | null {
  const { month, metric, workoutType } = goal;
  const activity = workoutType && normalize(workoutType);
  if (metric === "type" && !activity) return null;
  let seen = false, total = 0;
  for (const day of days) {
    if (!day.date.startsWith(`${month}-`)) continue;
    if (metric === "workouts" || metric === "runs" || metric === "type") {
      if (!day.workouts) continue;
      seen = true;
      for (const workout of day.workouts) {
        if (metric === "workouts" || (metric === "runs" && isRun(workout.type)) ||
            (metric === "type" && normalize(workout.type) === activity)) total++;
      }
    } else {
      if (metric === "steps" && day.missingSteps) continue;
      const value = metric === "steps" ? day.steps : metric === "hours" ? day.minutes : day.meters;
      if (value == null || !Number.isFinite(value) || value < 0) continue;
      seen = true;
      total += value;
    }
  }
  if (!seen) return null;
  if (metric === "hours") return total / 60;
  if (metric === "km") return total / 1000;
  if (metric === "miles") return total / 1609.344;
  return total;
}

export function demoGoals(days: Day[]): Goal[] {
  const goals: Goal[] = [];
  const months = new Set(days.map(day => day.date.slice(0, 7)));
  for (const month of months) {
    const targets = { steps: daysInMonth(month) * 10000, km: 180, hours: 24, workouts: 16, runs: 8 };
    for (const metric of Object.keys(targets) as (keyof typeof targets)[]) {
      const goal = { month, metric, target: targets[metric] };
      if (goalValue(goal, days) !== null) goals.push(goal);
    }
  }
  return goals;
}

// One target per calendar month and metric (or specific activity).
export function goalKey(goal: Goal) {
  return `${goal.month}/${goal.metric}/${normalize(goal.workoutType ?? "")}`;
}

export function mergeGoals(current: Goal[], incoming: Goal[]) {
  const merged = new Map(current.map(goal => [goalKey(goal), goal]));
  for (const goal of incoming) merged.set(goalKey(goal), goal);
  return [...merged.values()];
}

// Explicit allowlist for both transfers and sync: no activity, no pairing data.
export function targets(goals: Goal[]) {
  return goals.map(({ month, metric, target, workoutType }) => ({
    month, metric, target, workoutType: metric === "type" ? workoutType : undefined,
  }));
}

export function serializeGoals(goals: Goal[]) {
  return JSON.stringify({ version: 1, goals: targets(goals) });
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function parseGoals(text: string): Goal[] {
  if (text.length > maxFileBytes) throw new Error("File too large");
  const data: unknown = JSON.parse(text);
  if (!record(data) || data.version !== 1 || Object.keys(data).length !== 2 ||
      !Array.isArray(data.goals) || data.goals.length > maxGoals) throw new Error("Invalid goal file");
  const keys = new Set<string>();
  return data.goals.map((item: unknown) => {
    if (!record(item)) throw new Error("Invalid goal");
    const { month, target, workoutType } = item;
    const metric = metrics.find(m => m === item.metric);
    if (!metric || typeof month !== "string" || !validMonth(month) ||
        typeof target !== "number" || !validTarget(metric, target) ||
        Object.keys(item).length !== (metric === "type" ? 4 : 3)) throw new Error("Invalid goal");
    const goal: Goal = { month, metric, target };
    if (metric === "type") {
      if (typeof workoutType !== "string" || !validType(workoutType)) throw new Error("Invalid type");
      goal.workoutType = workoutType;
    }
    const key = goalKey(goal);
    if (keys.has(key)) throw new Error("Duplicate goal");
    keys.add(key);
    return goal;
  });
}

export type Pair = { code: string; revision: string; pending: boolean };
export const validToken = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f0-9]{64}$/.test(value);

// Store unsent edits and their base revision atomically. The file format for
// users who haven't opted in is unchanged, and disconnect removes the code.
export function localGoals(goals: Goal[], pair?: Pair) {
  return pair ? JSON.stringify({ pair, file: { version: 1, goals: targets(goals) } }) : serializeGoals(goals);
}

export function restoreGoals(text: string): { goals: Goal[]; pair?: Pair } {
  const data: unknown = JSON.parse(text);
  if (!record(data) || !record(data.pair)) return { goals: parseGoals(text) };
  const { code, revision, pending } = data.pair;
  if (!validToken(code) || !validToken(revision) || typeof pending !== "boolean") throw new Error("Invalid pairing");
  return { pair: { code, revision, pending }, goals: parseGoals(JSON.stringify(data.file)) };
}
