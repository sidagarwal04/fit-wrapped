import { createHash, randomBytes } from "node:crypto";
import { closeSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseGoals, serializeGoals, validToken, type Goal } from "./goals";

export type Snapshot = { revision: string; goals: Goal[] };
export class SyncError extends Error {
  constructor(readonly status: number, readonly current?: Snapshot) {
    super(`Goals sync failed (${status})`);
  }
}

const digest = (value: string) => createHash("sha256").update(value).digest("hex");

function read(path: string): Snapshot {
  try {
    const text = readFileSync(path, "utf8");
    return { revision: digest(text), goals: parseGoals(text) };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") throw new SyncError(404);
    throw error;
  }
}

// Keep request bodies and stored files strictly limited to the portable goals schema.
function validate(goals: unknown) {
  try {
    return parseGoals(JSON.stringify({ version: 1, goals }));
  } catch {
    throw new SyncError(400);
  }
}

export function syncGoals(input: unknown, directory = join(process.cwd(), ".fit-data", "goals")) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new SyncError(400);
  const body = input as Record<string, unknown>;
  const { action, revision } = body;
  const keys = Object.keys(body).sort().join(",");
  const valid = (action === "create" && keys === "action,goals") ||
    (action === "read" && keys === "action,code") ||
    (action === "write" && keys === "action,code,goals,revision" && validToken(revision)) ||
    (action === "delete" && keys === "action,code,revision" && validToken(revision));
  if (!valid) throw new SyncError(400);
  const code = action === "create" ? randomBytes(32).toString("hex") : body.code;
  if (!validToken(code)) throw new SyncError(400);
  const path = join(directory, `${digest(code)}.json`);
  if (action === "read") return read(path);

  const goals = action === "delete" ? [] : validate(body.goals);
  if (action === "create") mkdirSync(directory, { recursive: true, mode: 0o700 });
  // The exclusive staging file also serializes compare-and-swap across Node workers.
  const temp = `${path}.tmp`;
  let fd;
  try {
    fd = openSync(temp, "wx", 0o600);
  } catch (error) {
    const reason = (error as NodeJS.ErrnoException).code;
    if (reason === "ENOENT") throw new SyncError(404);
    if (reason === "EEXIST") throw new SyncError(503);
    throw error;
  }
  let committed = false;
  try {
    if (action !== "create") {
      const current = read(path);
      if (revision !== current.revision) throw new SyncError(409, current);
    }
    if (action === "delete") {
      unlinkSync(path);
      return { deleted: true };
    }
    const text = serializeGoals(goals);
    writeFileSync(fd, text);
    renameSync(temp, path);
    committed = true;
    return { revision: digest(text), goals, ...(action === "create" && { code }) };
  } finally {
    closeSync(fd);
    if (!committed) unlinkSync(temp);
  }
}
