import { randomBytes } from "node:crypto";
import { closeSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { capacity, currentIndex, metrics, round, validDate, type Challenge, type Dashboard, type Metric, type Player } from "./matchups";
import { DAY } from "./recap";

type Room = Challenge & { members: (Player & { owner: string })[] };
type Input = Record<string, unknown>;
export class MatchError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

function label(value: unknown, max: number, field: string) {
  const text = typeof value === "string" ? value.trim().normalize() : "";
  if (!text || text.length > max || /[\p{Cc}\p{Cf}]/u.test(text)) {
    throw new MatchError(`Enter a ${field} of 1–${max} characters.`);
  }
  return text;
}

function challenge(input: Input, today: string): Challenge {
  const { metric, repeat, start, end } = input;
  if (typeof metric !== "string" || !Object.hasOwn(metrics, metric)) throw new MatchError("Choose a metric.");
  if (repeat !== "once" && repeat !== "weekly" && repeat !== "monthly") throw new MatchError("Choose a schedule.");
  if (!validDate(start) || !validDate(end) || end < start || end < today || Date.parse(end) - Date.parse(start) > 365 * DAY) {
    throw new MatchError("Choose up to 366 days, ending today or later.");
  }
  if (round({ start, end, repeat }, 0).end !== end) throw new MatchError("Check the repeating dates.");
  return {
    id: randomBytes(18).toString("base64url"), name: label(input.name, 48, "challenge name"),
    metric: metric as Metric, repeat, start, end,
  };
}

function update(rooms: Room[], input: Input, owner: string, today: string) {
  const { action, id } = input;
  if (action === "create") {
    const room = challenge(input, today);
    rooms.unshift({ ...room, members: [{ owner, alias: label(input.alias, 24, "display name"), scores: {} }] });
    return room.id;
  }

  const room = rooms.find(r => r.id === id);
  if (!room) throw new MatchError("This matchup no longer exists.", 404);
  const member = room.members.find(m => m.owner === owner);
  const period = round(room, currentIndex(room, today));
  if (action === "join") {
    if (member) return room.id;
    if (today > period.end) throw new MatchError("This matchup has ended.", 409);
    if (room.members.length >= capacity) throw new MatchError("This matchup is full.", 409);
    const alias = label(input.alias, 24, "display name");
    if (room.members.some(m => m.alias.toLowerCase() === alias.toLowerCase())) {
      throw new MatchError("That name is taken. Choose another.", 409);
    }
    room.members.push({ owner, alias, scores: {} });
    return room.id;
  }
  if (!member) throw new MatchError("Join the matchup first.", 403);
  const host = member === room.members[0];
  if (action === "delete" && host) {
    rooms.splice(rooms.indexOf(room), 1);
  } else if (action === "leave" && !host) {
    room.members.splice(room.members.indexOf(member), 1);
  } else if (action === "sync") {
    if (input.round !== period.start || today < period.start || today > period.end) {
      throw new MatchError("This round isn’t live. Refresh the leaderboard.", 409);
    }
    const total = input.total;
    const elapsed = 1 + (Date.parse(today) - Date.parse(period.start)) / DAY;
    const max = { steps: 1_000_000, distance: 5_000_000, minutes: 1440, streak: 1 }[room.metric];
    if (typeof total !== "number" || !Number.isSafeInteger(total) || total < 0 || total > max * elapsed) {
      throw new MatchError("Check the total in your activity data.");
    }
    member.scores[period.start] = total;
    return room.id;
  } else {
    throw new MatchError("That action isn’t available.", 403);
  }
}

function dashboard(rooms: Room[], owner: string, today: string, invite: unknown): Dashboard {
  const data: Dashboard = { today, matches: [] };
  for (const { members, ...room } of rooms) {
    const me = members.find(m => m.owner === owner);
    if (me) {
      data.matches.push({
        ...room, me: me.alias, host: members[0] === me,
        players: members.map(({ alias, scores }) => ({ alias, scores })),
      });
    } else if (room.id === invite) {
      data.invitation = { ...room, count: members.length };
    }
  }
  if (invite && !rooms.some(r => r.id === invite)) data.invalidInvite = true;
  return data;
}

function read(path: string): Room[] {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
}

// A single local server, with a short exclusive read-modify-rename transaction
// across workers. Readers always see a complete version. No user-supplied paths.
export function matchups(input: Input, owner: string, today: string, directory = join(process.cwd(), ".fit-data")) {
  const path = join(directory, "matchups.json");
  if (input.action === "read") return dashboard(read(path), owner, today, input.invite);
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const temp = `${path}.tmp`;
  let fd;
  try {
    fd = openSync(temp, "wx", 0o600);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST") throw new MatchError("Another update is in progress. Try again.", 409);
    throw e;
  }
  try {
    const rooms = read(path);
    const focus = update(rooms, input, owner, today);
    const result = { ...dashboard(rooms, owner, today, input.invite), focus };
    writeFileSync(fd, JSON.stringify(rooms));
    renameSync(temp, path);
    return result;
  } catch (e) {
    unlinkSync(temp);
    throw e;
  } finally {
    closeSync(fd);
  }
}
