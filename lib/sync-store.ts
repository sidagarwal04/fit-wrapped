import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { getStore } from "@netlify/blobs";
import { validDate } from "./import-data";
import { activities } from "./sync-data";
import type { Day, Workout } from "./recap";

// Node route handlers only. The caller authenticates sub, checks consent and
// excludes dates already covered by Google before sending any supplements.
if (typeof window !== "undefined") throw new Error("Server only");

const name = "fit-supplements-v1";
const limit = 512 * 1024;
const ivBytes = 12, tagBytes = 16;
type Blobs = {
  getWithMetadata(key: string): Promise<{ data: string; etag?: string } | null>;
  set(key: string, data: string, condition: { onlyIfNew: true } | { onlyIfMatch: string }): Promise<{ modified: boolean; etag?: string }>;
};

function check(ok: unknown): asserts ok {
  if (!ok) throw new RangeError("Invalid sync data");
}

function fields(value: unknown, allowed: string[]): asserts value is Record<string, unknown> {
  check(value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype &&
    Object.keys(value).every(key => allowed.includes(key)));
}

function amount(value: unknown, max: number) {
  check(typeof value === "number" && value >= 0 && value <= max);
  return value;
}

function steps(value: unknown) {
  check(Number.isInteger(value));
  return amount(value, 500_000);
}

function workout(value: unknown, date: string): Workout {
  fields(value, ["date", "time", "type", "minutes", "meters", "steps"]);
  const { type, time } = value;
  check(value.date === date && typeof time === "string" && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time));
  check(typeof type === "string" && type.length <= 32 && activities.has(type));
  const minutes = amount(value.minutes, 1440);
  check(minutes > 0);
  const result: Workout = { date, time, type, minutes };
  if ("meters" in value) result.meters = amount(value.meters, 2_000_000);
  if ("steps" in value) result.steps = steps(value.steps);
  return result;
}

function calendarDate(value: unknown): asserts value is string {
  check(typeof value === "string" && validDate(value));
}

// An incoming batch must be nonempty and year-to-date. Stored data can be
// from a previous year, or [] for a tombstone, but never spans multiple years.
function validate(input: unknown, today?: string) {
  check(Array.isArray(input) && input.length <= 366 && (!today || input.length));
  const days = new Map<string, Day>();
  let year = today?.slice(0, 4);
  for (const value of input) {
    fields(value, ["date", "steps", "missingSteps", "minutes", "meters", "kcal", "workouts"]);
    const { date } = value;
    calendarDate(date);
    year ??= date.slice(0, 4);
    check(date.startsWith(year) && (!today || date <= today) && !days.has(date));
    const day: Day = { date, steps: steps(value.steps) };
    if ("minutes" in value) day.minutes = amount(value.minutes, 1440);
    if ("meters" in value) day.meters = amount(value.meters, 2_000_000);
    if ("kcal" in value) day.kcal = amount(value.kcal, 100_000);
    if ("workouts" in value) {
      check(Array.isArray(value.workouts) && value.workouts.length && value.workouts.length <= 128);
      day.workouts = Array.from(value.workouts, entry => workout(entry, date));
    }
    if ("missingSteps" in value) {
      check(value.missingSteps === true && day.steps === 0 && (day.minutes || day.kcal || day.workouts));
      day.missingSteps = true;
    }
    days.set(date, day);
  }
  return days;
}

function encode(days: Day[]) {
  const data = Buffer.from(JSON.stringify(days));
  check(data.length <= limit);
  return data;
}

export function createSyncStore(master: Buffer, store: Blobs = getStore({ name, consistency: "strong" })) {
  check(Buffer.isBuffer(master) && master.length >= 32);
  const derive = (purpose: string) => createHmac("sha256", master).update(`${name}:${purpose}`).digest();
  const indexKey = derive("index"), encryptionKey = derive("encryption"), versionKey = derive("version");

  async function load(sub: string, expected?: string) {
    check(typeof sub === "string" && /^[\x21-\x7e]{1,255}$/.test(sub));
    const key = createHmac("sha256", indexKey).update(sub).digest("hex");
    const blob = await store.getWithMetadata(key);
    if (blob && !blob.etag) throw new Error("Missing sync ETag");
    const revision = (etag: string) => createHmac("sha256", versionKey).update(key).update(etag).digest("base64url");
    const version = revision(blob?.etag ?? "");
    if (expected !== undefined && expected !== version) throw new Error("Stale sync version");
    const aad = Buffer.from(`${name}:${key}`);
    const secret = createHmac("sha256", encryptionKey).update(key).digest();
    let days: Day[] = [];
    if (blob) {
      check(blob.data.length <= Math.ceil((limit + ivBytes + tagBytes) * 4 / 3));
      const raw = Buffer.from(blob.data, "base64url");
      check(raw.length <= limit + ivBytes + tagBytes && raw.length > ivBytes + tagBytes &&
        raw.toString("base64url") === blob.data);
      const decipher = createDecipheriv("aes-256-gcm", secret, raw.subarray(0, ivBytes));
      decipher.setAAD(aad);
      decipher.setAuthTag(raw.subarray(-tagBytes));
      const plain = Buffer.concat([decipher.update(raw.subarray(ivBytes, -tagBytes)), decipher.final()]);
      days = [...validate(JSON.parse(plain.toString("utf8"))).values()];
    }

    async function write(records: Day[]) {
      const iv = randomBytes(ivBytes);
      const cipher = createCipheriv("aes-256-gcm", secret, iv);
      cipher.setAAD(aad);
      const data = Buffer.concat([iv, cipher.update(encode(records)), cipher.final(), cipher.getAuthTag()]);
      const result = await store.set(key, data.toString("base64url"),
        blob ? { onlyIfMatch: blob.etag! } : { onlyIfNew: true });
      if (!result.modified) throw new Error("Stale sync version");
      if (!result.etag) throw new Error("Missing sync ETag");
      // Bind the next ticket to exactly this write, never a racing later edit.
      return revision(result.etag);
    }
    return { days, version, write };
  }

  return {
    async read(sub: string, today: string) {
      calendarDate(today);
      const { days, version } = await load(sub);
      return {
        days: days.filter(day => day.date.startsWith(today.slice(0, 4)) && day.date <= today),
        version, hasHistory: days.length > 0,
      };
    },
    async save(sub: string, today: string, version: string, days: unknown) {
      calendarDate(today);
      check(typeof version === "string");
      const merged = validate(days, today);
      encode([...merged.values()]); // Bound the submission even if every date overlaps.
      const current = await load(sub, version);
      for (const day of current.days) {
        // A timezone change must not drop a newer day or roll a year backwards.
        if (day.date.slice(0, 4) > today.slice(0, 4)) throw new Error("Stale sync year");
        if (day.date.startsWith(today.slice(0, 4))) merged.set(day.date, day);
      }
      return current.write([...merged.values()].sort((a, b) => a.date.localeCompare(b.date)));
    },
    async remove(sub: string, version: string) {
      check(typeof version === "string");
      const current = await load(sub, version);
      // A physical delete would let a stale onlyIfNew writer resurrect data.
      // Retain only the opaque key and a freshly randomized encryption of [].
      return current.write([]);
    },
  };
}
