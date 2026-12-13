import { Unzip, UnzipInflate, type UnzipFile } from "fflate";
import Papa from "papaparse";
import { activity, addWorkout, metric, sortedDays, validDate } from "./import-data";
import type { Day, Workout } from "./recap";

export const csvLimit = 8 * 1024 * 1024;
export class FitEntryTooLarge extends Error {}
const missing = "Choose the Daily activity metrics.csv summary from Google Fit, or a Fit-only Takeout ZIP containing it.";

function dailyCSV(text: string, days: Map<string, Day>) {
  const result = Papa.parse<Record<string, string>>(text, {
    header: true,
    transformHeader: h => h.trim().toLowerCase(),
    skipEmptyLines: "greedy",
  });
  const fields = result.meta.fields;
  if (!fields?.includes("date") || !fields.some(field =>
    ["step count", "move minutes count", "move minutes", "active minutes"].includes(field))) throw new Error(missing);
  for (const row of result.data) {
    const date = row.date?.trim();
    const steps = metric(row["step count"]);
    const minutes = metric(row["move minutes count"] ?? row["move minutes"] ?? row["active minutes"]);
    const meters = metric(row["distance (m)"]);
    // Fit's ordinary "Calories (kcal)" includes resting expenditure.
    const kcal = metric(row["active calories (kcal)"] ?? row["active energy (kcal)"]);
    if (!validDate(date) || (steps != null && !Number.isSafeInteger(steps))) continue;
    if (steps == null && !minutes && !kcal) continue;
    const day: Day = steps == null ? { date, steps: 0, missingSteps: true } : { date, steps };
    if (minutes != null) day.minutes = minutes;
    if (meters != null) day.meters = meters;
    if (kcal != null) day.kcal = kcal;
    days.set(date, day);
  }
}

// https://developers.google.com/fit/rest/v1/reference/activity-types
const fitTypes: Record<number, string> = {
  1: "Cycling", 7: "Walking", 8: "Running", 9: "Aerobics", 10: "Badminton", 12: "Basketball",
  15: "Cycling", 16: "Cycling", 17: "Cycling", 18: "Cycling", 19: "Cycling", 20: "Boxing",
  21: "Calisthenics", 22: "Circuit Training", 23: "Cricket", 24: "Dancing", 25: "Elliptical",
  29: "Soccer", 32: "Golf", 35: "Hiking", 49: "Pilates", 53: "Rowing", 54: "Rowing",
  56: "Running", 57: "Running", 58: "Running", 77: "Stair Climbing", 80: "Strength",
  82: "Swimming", 83: "Swimming", 84: "Swimming", 87: "Tennis", 88: "Treadmill",
  93: "Walking", 94: "Walking", 95: "Walking", 97: "Strength", 100: "Yoga",
  101: "Zumba", 108: "Other", 113: "Crossfit", 114: "HIIT", 115: "Interval Training", 116: "Walking",
};

type Session = {
  fitnessActivity?: string; activityType?: number | string;
  startTime?: string; endTime?: string; startTimeMillis?: string; endTimeMillis?: string;
  activeTimeMillis?: string; duration?: string;
  aggregate?: { metricName: string; floatValue?: number; intValue?: number }[];
};

function jsonSession(row: Session) {
  const kind = row?.fitnessActivity ?? row?.activityType;
  if (typeof kind !== "number" && (typeof kind !== "string" || !kind.trim())) return;
  const type = /^\d+$/.test(String(kind)) ? fitTypes[Number(kind)] : activity(String(kind));
  if (!type || /^unknown$/i.test(String(kind))) return;
  const start = typeof row.startTime === "string" ? Date.parse(row.startTime) : Number(row.startTimeMillis);
  const end = typeof row.endTime === "string" ? Date.parse(row.endTime) : Number(row.endTimeMillis);
  const duration = typeof row.duration === "string" && row.duration.endsWith("s")
    ? metric(row.duration.slice(0, -1)) : undefined;
  const minutes = (metric(row.activeTimeMillis) ?? (duration != null ? duration * 1000 : end - start)) / 60000;
  const get = (key: string) => {
    const entry = Array.isArray(row.aggregate) && row.aggregate.find(e => e?.metricName === `com.google.${key}`);
    return entry ? metric(entry.floatValue ?? entry.intValue) : undefined;
  };
  return { start, local: row.startTime, type, minutes, meters: get("distance.delta"), steps: get("step_count.delta") };
}

function tcxSession(text: string, filename: string) {
  const sport = text.match(/<Activity\b[^>]*\bSport=["']([^"']+)["']/i)?.[1];
  if (!sport) return;
  const local = text.match(/<Lap\b[^>]*\bStartTime=["']([^"']+)["']/i)?.[1] ?? text.match(/<Id>([^<]+)<\/Id>/i)?.[1];
  if (!local) return;
  // "Other" in Garmin's TCX schema also covers walking, yoga, strength, etc.
  const label = filename.match(/_PT[\d.HMS]+_([^/]+)\.tcx$/i)?.[1];
  const type = activity(sport === "Other" && label ? label : sport);
  let seconds = 0, meters: number | undefined;
  for (const lap of text.split(/<Lap\b/i).slice(1)) {
    // Trackpoint distances are cumulative, not additional lap distances.
    const header = lap.split(/<Track\b/i, 1)[0];
    seconds += metric(header.match(/<TotalTimeSeconds>([^<]+)/i)?.[1]) ?? 0;
    const distance = metric(header.match(/<DistanceMeters>([^<]+)/i)?.[1]);
    if (distance != null) meters = (meters ?? 0) + distance;
  }
  return { start: Date.parse(local), local, type, minutes: seconds / 60, meters };
}

// Process one entry at a time. A Fit archive may contain thousands of GPS files.
export function takeoutArchive(onOther?: (entry: UnzipFile) => void) {
  const days = new Map<string, Day>();
  const workouts = new Map<number, Workout>();
  let foundCSV = false;
  function save(name: string, info: ReturnType<typeof tcxSession> | ReturnType<typeof jsonSession>) {
    if (!info || !(info.minutes > 0 && Number.isFinite(info.minutes)) || !Number.isFinite(new Date(info.start).valueOf())) return;
    if (/^(sleep|still|in vehicle|tilting|meditation|on foot|inactive|guided breathing)\b/i.test(info.type)) return;
    // Takeout filenames preserve local time even when the JSON timestamp is UTC.
    const match = name.match(/(?:^|\/)(\d{4}-\d\d-\d\d)T(\d\d)_(\d\d)_\d\d/);
    const local = match ? `${match[1]}T${match[2]}:${match[3]}`
      : typeof info.local === "string" ? info.local : new Date(info.start).toISOString();
    const date = local.slice(0, 10);
    if (!validDate(date)) return;
    const workout: Workout = { date, time: local.slice(11, 16), type: info.type, minutes: info.minutes };
    if (info.meters != null) workout.meters = info.meters;
    if ("steps" in info && info.steps != null) workout.steps = info.steps;
    // The same workout often appears both in Activities and All Sessions.
    const key = Math.floor(info.start / 1000);
    const other = workouts.get(key);
    workouts.set(key, /\.json$/i.test(name) ? { ...other, ...workout } : { ...workout, ...other });
  }
  const archive = new Unzip(entry => {
    const name = entry.name;
    const csv = /(^|\/)daily activity metrics\.csv$/i.test(name);
    const json = /(^|\/)(all sessions|sessions)\/[^/]+\.json$/i.test(name);
    const tcx = /(^|\/)(activities|all sessions)\/[^/]+\.tcx$/i.test(name);
    if (!(csv || json || tcx)) return onOther?.(entry);
    const decoder = new TextDecoder();
    const limit = tcx ? 32 * 1024 * 1024 : csvLimit;
    let text = "", size = 0;
    entry.ondata = (error, data, final) => {
      if (error) throw error;
      size += data.length;
      if (size > limit) throw new FitEntryTooLarge("This Google Fit entry is too large. Try the daily CSV.");
      text += decoder.decode(data, { stream: !final });
      if (!final) return;
      if (csv) {
        dailyCSV(text, days);
        foundCSV = true;
      } else if (tcx) {
        save(name, tcxSession(text, name));
      } else {
        let value;
        try { value = JSON.parse(text); } catch { return; }
        const sessions = value?.session ?? value?.sessions ?? value;
        for (const row of Array.isArray(sessions) ? sessions : [sessions]) save(name, jsonSession(row));
      }
    };
    entry.start();
  });
  archive.register(UnzipInflate);
  function finish() {
    if (!foundCSV && !workouts.size) throw new Error(missing);
    for (const workout of workouts.values()) addWorkout(days, workout);
    return sortedDays(days);
  }
  return { archive, finish };
}

export function readTakeout(bytes: Uint8Array, zip: boolean): Day[] {
  if (zip) {
    const { archive, finish } = takeoutArchive();
    for (let i = 0; i < bytes.length; i += 65536) archive.push(bytes.subarray(i, i + 65536));
    archive.push(new Uint8Array(), true);
    return finish();
  }
  if (bytes.length > csvLimit) throw new Error(missing);
  const days = new Map<string, Day>();
  dailyCSV(new TextDecoder().decode(bytes), days);
  return sortedDays(days);
}
