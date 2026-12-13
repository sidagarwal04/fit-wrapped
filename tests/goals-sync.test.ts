import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { POST } from "../app/api/goals/route";
import { localGoals, maxFileBytes, restoreGoals, serializeGoals, type Goal } from "../lib/goals";

const goal: Goal = { month: "2026-12", metric: "steps", target: 230000 };
const updated = { ...goal, target: 250000 };
const origin = "https://fit.example";

function setup(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), "fit-goals-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  t.mock.method(process, "cwd", () => root);
  return join(root, ".fit-data", "goals");
}

function post(body: unknown, headers: Record<string, string> = {}) {
  return POST(new Request(`${origin}/api/goals`, {
    method: "POST", body: JSON.stringify(body),
    headers: { origin, host: "fit.example", "Content-Type": "application/json", ...headers },
  }));
}

test("server issues independent pairing codes; only validated targets reach disk", async t => {
  const dir = setup(t);
  const created = await post({ action: "create", goals: [goal] });
  assert.equal(created.status, 200);
  assert.match(created.headers.get("cache-control")!, /no-store/);
  const { code, revision } = await created.json();
  assert.match(code, /^[0-9a-f]{64}$/);
  const file = createHash("sha256").update(code).digest("hex") + ".json";
  assert.deepEqual(readdirSync(dir), [file]);
  assert.equal(readFileSync(join(dir, file), "utf8"), serializeGoals([goal]));
  assert.deepEqual(await (await post({ action: "read", code })).json(), { revision, goals: [goal] });
  const other = await (await post({ action: "create", goals: [] })).json();
  assert.notEqual(other.code, code);
  assert.deepEqual((await (await post({ action: "read", code: other.code })).json()).goals, []);
});

test("stale writes and deletes return the other copy until resolved against its revision", async t => {
  const dir = setup(t);
  const { code, revision } = await (await post({ action: "create", goals: [] })).json();
  const saved = await (await post({ action: "write", code, revision, goals: [goal] })).json();
  assert.notEqual(saved.revision, revision);
  for (const action of [{ action: "write", goals: [updated] }, { action: "delete" }]) {
    const stale = await post({ ...action, code, revision });
    assert.equal(stale.status, 409);
    assert.deepEqual(await stale.json(), saved);
  }
  const resolved = await post({ action: "write", code, revision: saved.revision, goals: [updated] });
  assert.equal(resolved.status, 200);
  const latest = await resolved.json();
  assert.deepEqual(latest.goals, [updated]);
  assert.deepEqual(await (await post({ action: "read", code })).json(), latest);
  assert.equal((await post({ action: "delete", code, revision: latest.revision })).status, 200);
  assert.equal((await post({ action: "read", code })).status, 404);
  assert.equal((await post({ action: "write", code, revision: latest.revision, goals: [goal] })).status, 404);
  assert.deepEqual(readdirSync(dir), []);
});

test("reject foreign origins, oversized bodies, malformed targets and extra activity fields", async t => {
  const dir = setup(t);
  const create = { action: "create", goals: [goal] };
  assert.equal((await post(create, { origin: "https://other.example" })).status, 403);
  assert.equal((await post(create, { "Content-Type": "text/plain" })).status, 403);
  assert.equal((await post("x".repeat(maxFileBytes))).status, 413);
  const { code, revision } = await (await post(create)).json();
  for (const bad of [
    { ...create, days: [] }, { ...create, source: "Demo" }, { ...create, goals: [goal, goal] },
    { action: "read", code: "" }, { action: "write", code, goals: [] }, { action: "delete", code },
    { action: "write", code, revision, goals: [{ ...goal, workouts: [] }] },
    { action: "write", code, revision, goals: [{ ...goal, target: 0 }] },
  ]) assert.equal((await post(bad)).status, 400);
  assert.deepEqual(readdirSync(dir).length, 1);
  assert.deepEqual(await (await post({ action: "read", code })).json(), { goals: [goal], revision });
});

test("reload preserves unsynced edits; disconnect and exports retain only goals", () => {
  const pair = { code: "a".repeat(64), revision: "b".repeat(64), pending: true };
  const restored = restoreGoals(localGoals([updated], pair));
  assert.deepEqual(restored, { pair, goals: [updated] });
  const portable = serializeGoals(restored.goals);
  assert.equal(portable, localGoals([updated]));
  assert.ok(!portable.includes(pair.code));
  assert.deepEqual(restoreGoals(portable), { goals: [updated] });
  assert.throws(() => restoreGoals(localGoals([updated], { ...pair, revision: "" })));
});
