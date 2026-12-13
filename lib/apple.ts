import { activity, addWorkout, dayFor, metric, sortedDays, validDate } from "./import-data";
import type { Day, Workout } from "./recap";

type Attributes = Record<string, string>;
type Field = "steps" | "meters" | "kcal" | "minutes";
const fields: Record<string, Field> = {
  StepCount: "steps", ActiveEnergyBurned: "kcal", AppleExerciseTime: "minutes",
  DistanceWalkingRunning: "meters", DistanceCycling: "meters", DistanceSwimming: "meters",
  DistanceWheelchair: "meters", DistanceDownhillSnowSports: "meters", DistanceRowing: "meters",
};
const quantities = new Map(Object.entries(fields).map(([kind, field]) => [`HKQuantityTypeIdentifier${kind}`, { kind, field }]));
const distance: Record<string, number> = { m: 1, km: 1000, mi: 1609.344, yd: 0.9144, ft: 0.3048 };
const energy: Record<string, number> = { kcal: 1, Cal: 1, kJ: 1 / 4.184, J: 1 / 4184, cal: 0.001 };
const duration: Record<string, number> = { min: 1, s: 1 / 60, hr: 60, h: 60 };

function convert(raw: string, unit: string, factors: Record<string, number>) {
  const value = metric(raw);
  if (value != null && typeof factors[unit] === "number") return value * factors[unit];
}

function attributes(tag: string) {
  const attrs: Attributes = Object.create(null);
  for (const match of tag.matchAll(/(\w+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    attrs[match[1]] = match[2] ?? match[3];
  }
  return attrs;
}

function timestamp(value: string) {
  // Apple uses e.g. 2025-01-20 14:00:00 +0530, not a browser-portable ISO timestamp.
  return Date.parse(value?.replace(" ", "T").replace(/ ([+-]\d\d)(\d\d)$/, "$1:$2"));
}

function workout(attrs: Attributes): Workout | undefined {
  const date = attrs.startDate?.slice(0, 10);
  if (!validDate(date) || !attrs.workoutActivityType) return;
  const minutes = convert(attrs.duration, attrs.durationUnit ?? "min", duration)
    ?? (timestamp(attrs.endDate) - timestamp(attrs.startDate)) / 60000;
  if (!(minutes > 0 && Number.isFinite(minutes))) return;
  const result: Workout = { date, time: attrs.startDate.slice(11, 16), minutes, type: activity(attrs.workoutActivityType) };
  const meters = convert(attrs.totalDistance, attrs.totalDistanceUnit, distance);
  const kcal = convert(attrs.totalEnergyBurned, attrs.totalEnergyBurnedUnit, energy);
  if (meters != null) result.meters = meters;
  if (kcal != null) result.kcal = kcal;
  return result;
}

function quantity(attrs: Attributes, raw: string) {
  const entry = quantities.get(attrs.type);
  if (!entry) return;
  const { kind, field } = entry;
  const value = field === "meters" ? convert(raw, attrs.unit, distance)
    : field === "kcal" ? convert(raw, attrs.unit, energy)
    : field === "minutes" ? convert(raw, attrs.unit, duration)
    : metric(raw);
  if (value != null) return { kind, field, value };
}

// HealthKit's device priority isn't exported. Use the largest per-source total
// per quarter-hour and quantity to limit Watch + phone overlap, not both totals.
type Samples = { date: string; field: Field; sources: Map<number, Float64Array> };

export function appleReader() {
  const decoder = new TextDecoder();
  const days = new Map<string, Day>();
  const samples = new Map<string, Samples>();
  const sourceIds = new Map<string, number>();
  const summaries = new Map<string, Pick<Day, "minutes" | "kcal">>();
  let current: Workout | undefined;
  let opened = false, closed = false, carry = "";

  function record(attrs: Attributes) {
    const q = quantity(attrs, attrs.value);
    if (!q || !attrs.startDate) return;
    const date = attrs.startDate.slice(0, 10);
    const key = `${date}/${q.kind}`;
    let group = samples.get(key);
    if (!group) {
      if (!validDate(date)) return;
      group = { date, field: q.field, sources: new Map() };
      samples.set(key, group);
    }
    // Intern names once: long substrings can otherwise retain entire decoded chunks.
    const name = attrs.sourceName ?? "";
    let source = sourceIds.get(name);
    if (source == null) {
      source = sourceIds.size;
      sourceIds.set(name, source);
    }
    let buckets = group.sources.get(source);
    if (!buckets) {
      buckets = new Float64Array(96);
      group.sources.set(source, buckets);
    }
    const hour = Number(attrs.startDate.slice(11, 13));
    const minute = Number(attrs.startDate.slice(14, 16));
    buckets[hour * 4 + Math.floor(minute / 15)] += q.value;
  }

  function summary(attrs: Attributes) {
    if (!validDate(attrs.dateComponents)) return;
    const minutes = metric(attrs.appleExerciseTime);
    const kcal = convert(attrs.activeEnergyBurned, attrs.activeEnergyBurnedUnit, energy);
    if (minutes != null || kcal != null) summaries.set(attrs.dateComponents, { minutes, kcal });
  }

  // Match only Apple's known start tags. No DOM, external resources or entity expansion.
  // Keep the incomplete last tag between UTF-8 chunks, never a whole workout or document.
  function push(bytes: Uint8Array, final: boolean) {
    const text = carry + decoder.decode(bytes, { stream: !final });
    const last = text.lastIndexOf("<");
    carry = last >= 0 && last > text.lastIndexOf(">") ? text.slice(last) : "";
    if (carry.length > 1024 * 1024) throw new Error("Invalid Apple Health XML.");
    for (const match of text.matchAll(/<(\/?HealthData|Record|\/?Workout|WorkoutStatistics|ActivitySummary)\b[^>]*>/g)) {
      const [tag, name] = match;
      if (name === "HealthData") opened = true;
      if (!opened || closed) continue;
      if (name === "/HealthData") closed = true;
      if (name === "Record" && /Identifier(StepCount|Distance|ActiveEnergyBurned|AppleExerciseTime)/.test(tag)) {
        record(attributes(tag));
      } else if (name === "ActivitySummary") {
        summary(attributes(tag));
      } else if (name === "Workout") {
        current = workout(attributes(tag));
        if (current) addWorkout(days, current);
        if (tag.endsWith("/>")) current = undefined;
      } else if (name === "/Workout") {
        current = undefined;
      } else if (name === "WorkoutStatistics" && current) {
        const attrs = attributes(tag);
        const q = quantity(attrs, attrs.sum);
        if (q && q.field !== "minutes") current[q.field] = q.value;
      }
    }
  }

  function finish() {
    if (!closed) throw new Error("Choose a complete Apple Health export.xml or its ZIP.");
    for (const { date, field, sources } of samples.values()) {
      const totals = new Float64Array(96);
      for (const source of sources.values()) {
        for (let i = 0; i < totals.length; i++) totals[i] = Math.max(totals[i], source[i]);
      }
      const day = dayFor(days, date);
      day[field] = (day[field] ?? 0) + totals.reduce((a, b) => a + b, 0);
      if (field === "steps") {
        day.steps = Math.round(day.steps);
        delete day.missingSteps;
      }
    }
    // Apple Watch summaries already account for overlapping energy and exercise records.
    for (const [date, summary] of summaries) {
      const day = dayFor(days, date);
      if (summary.minutes != null) day.minutes = summary.minutes;
      if (summary.kcal != null) day.kcal = summary.kcal;
    }
    return sortedDays(days);
  }
  return { push, finish };
}
