import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { generateKeyPair, SignJWT } from "jose";
import { NextRequest, NextResponse } from "next/server";
import { GET, PATCH, POST } from "../app/api/google/route";
import FitRecovery from "../app/FitRecovery";
import Privacy from "../app/Privacy";
import { syncCopy } from "../app/sync-copy";
import { fitAdditions, mergeFitDays } from "../lib/fit-recovery";
import { scope } from "../lib/health";
import { uploadDays } from "../lib/sync-data";
import { serveSync, syncBody, syncConfig } from "../lib/sync-service";
import { openSync } from "../lib/sync-session";
import { createSyncStore } from "../lib/sync-store";

const local = "http://localhost:3000";
const host = "https://fit-wrapped.netlify.app";
const key = Buffer.alloc(32, 11);
const nonce = "fit-sync-" + "a".repeat(43);
const binding = "b".repeat(43);
const date = new Date().toISOString().slice(0, 4) + "-01-01";
const missing = { date, steps: 107, workouts: [{ date, time: "11:48", type: "Walking", minutes: 9 }] };
const clients = { GOOGLE_CLIENT_ID: "dev", GOOGLE_CLIENT_SECRET: "synthetic" };

async function fixture() {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const rows = new Map<string, { data: string; etag: string }>();
  let rev = 0;
  const store = createSyncStore(key, {
    async getWithMetadata(key) { return rows.get(key) ?? null; },
    async set(key, data, condition) {
      if ("onlyIfNew" in condition ? rows.has(key) : rows.get(key)?.etag !== condition.onlyIfMatch) {
        return { modified: false };
      }
      const etag = String(++rev);
      rows.set(key, { data, etag });
      return { modified: true, etag };
    },
  });
  const token = (client: string, sub: string, challenge = nonce, age = 0) =>
    new SignJWT({ nonce: challenge }).setProtectedHeader({ alg: "RS256" })
      .setIssuer("https://accounts.google.com").setSubject(sub).setAudience(client)
      .setIssuedAt(Math.floor(Date.now()/1000) - age).setExpirationTime("1h").sign(privateKey);
  const run = (client: string, command: Parameters<typeof serveSync>[2]) =>
    serveSync(key, client, command, store, async () => publicKey);
  return { rows, token, run };
}

test("sync is off unless explicitly configured for the exact host or localhost", () => {
  const config = (env: Record<string, string>) => syncConfig({ NODE_ENV: "test", ...clients, ...env });
  assert.equal(config({}), undefined);
  assert.equal(config({ APP_ORIGIN: host, FIT_SYNC_KEY: "bad" }), undefined);
  assert.equal(config({ APP_ORIGIN: host, FIT_SYNC_KEY: key.toString("hex"), CONTEXT: "deploy-preview" }), undefined);
  assert.equal(config({ APP_ORIGIN: "https://preview.example", FIT_SYNC_KEY: key.toString("hex") }), undefined);
  assert.equal(config({ APP_ORIGIN: local, FIT_SYNC_KEY: key.toString("hex") }), undefined);
  assert.deepEqual(config({ FIT_SYNC_LOCAL: "true" }), { mode: "local", client: "dev" });
  assert.deepEqual(config({ APP_ORIGIN: host, FIT_SYNC_KEY: key.toString("hex"),
    FIT_SYNC_LOCAL_CLIENT_ID: "trusted" }), { mode: "host", client: "dev", localClient: "trusted", key });
});

test("fresh Google subject restores across trusted clients; no cross-client tickets, stale saves or unconsented writes", async () => {
  const { rows, token, run } = await fixture();
  const open = async (client: string, sub: string, challenge = nonce) =>
    run(client, { action: "open", idToken: await token(client, sub, challenge), nonce: challenge, binding, offset: 0 });
  const first = await open("dev", "alice");
  assert.equal(rows.size, 0);
  const save: Parameters<typeof run>[1] = { action: "save", binding, ticket: first.ticket, consent: true, days: [missing] };
  await assert.rejects(run("dev", JSON.parse(JSON.stringify({ ...save, consent: false }))));
  await assert.rejects(run("dev", { ...save, binding: "c".repeat(43) }));
  await assert.rejects(run("prod", save));
  assert.equal(rows.size, 0);
  const saved = await run("dev", save);
  assert.equal(saved.hasHistory, true);
  assert.deepEqual((await open("prod", "bob")).days, []);
  const restored = await open("prod", "alice");
  assert.deepEqual(restored.days, [missing]);
  assert.doesNotMatch(restored.ticket, /alice|Walking/);
  const manage = await open("prod", "alice", nonce.replace("sync", "manage"));
  assert.deepEqual(manage.days, []);
  assert.ok(manage.hasHistory);
  await assert.rejects(run("prod", { ...save, ticket: manage.ticket }));
  await run("prod", { action: "remove", ticket: manage.ticket, binding });
  await assert.rejects(run("dev", { ...save, ticket: saved.ticket }));
  assert.deepEqual((await open("dev", "alice")).days, []);
});

test("reject wrong OAuth audience, nonce, expiry window and invalid signature before reading activity", async () => {
  const { run, token } = await fixture();
  const invalid = [await token("untrusted", "alice"), await token("dev", "alice", nonce + "x"),
    await token("dev", "alice", nonce, 601), await (await fixture()).token("dev", "alice")];
  for (const idToken of invalid) await assert.rejects(run("dev", { action: "open", idToken, nonce, offset: 0, binding }));
});

test("fresh-only local login and PATCH: validate consent, account switch, overlap, logout, and fail safely offline", async t => {
  Object.assign(process.env, clients, { FIT_SYNC_LOCAL: "true", APP_ORIGIN: local });
  const { run, token, rows } = await fixture();
  const id = await token("dev", "alice");
  let online = true;
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    if (url.includes("oauth2.googleapis.com")) return Response.json({ scope, access_token: "fake", id_token: id });
    if (url.includes("health.googleapis.com")) return Response.json({ healthUserId: "synthetic", rollupDataPoints: [] });
    assert.equal(url, `${host}/api/sync`);
    assert.equal(init.redirect, "error");
    assert.doesNotMatch(String(init.body), /"synthetic"|"fake"|occupied|2099-02-01/);
    if (!online) throw new Error("offline");
    return Response.json(await run("dev", JSON.parse(String(init.body))));
  });
  const config = syncConfig()!;
  const begin = async (days: typeof missing[]) => {
    const session = await openSync(config, id, nonce, 0, days);
    const response = new NextResponse();
    session.attach(response);
    const cookie = response.cookies.get("fit-supplement")!;
    assert.ok(cookie.httpOnly && cookie.sameSite === "strict" && cookie.maxAge! <= 1200);
    return { ...session.sync, cookie };
  };
  const patch = (session: Awaited<ReturnType<typeof begin>>, body: object, origin = local) => {
    const req = new NextRequest(`${local}/api/google`, { method: "PATCH", body: JSON.stringify(body),
      headers: { origin, "content-type": "application/json", "x-fit-session": session.tag } });
    req.cookies.set(session.cookie.name, session.cookie.value);
    return PATCH(req);
  };
  const first = await begin([missing]);
  const second = await begin([]);
  const update = { ticket: second.ticket, action: "save", days: [missing], consent: true };
  assert.equal((await patch(first, { ...update, ticket: first.ticket })).status, 403);
  assert.equal((await patch(second, { ...update, ticket: first.ticket })).status, 403);
  assert.equal((await patch(second, { ...update, consent: false })).status, 403);
  assert.equal((await patch(second, update, "https://other.example")).status, 403);
  assert.equal(rows.size, 0);
  assert.equal((await patch(second, update)).status, 200);
  const exit = await patch(second, { action: "exit" });
  assert.equal(exit.cookies.get("fit-supplement")!.maxAge, 0);
  assert.equal(rows.size, 1);

  const start = GET(new NextRequest(`${local}/api/google?start`));
  const params = new URL(start.headers.get("location")!).searchParams;
  assert.equal(params.get("scope"), `openid ${scope}`);
  assert.ok(params.get("nonce")?.startsWith("fit-sync-"));
  const request = new NextRequest(`${local}/api/google`, { method: "POST", headers: { origin: local } });
  request.cookies.set("fit-code", JSON.stringify({ code: "code", verifier: "test", nonce }));
  const restored = await POST(request);
  const result = await restored.json();
  assert.deepEqual(result.days, [missing]);
  assert.equal(result.recovered, true);
  assert.equal(result.emptyHealth, true);
  assert.doesNotMatch(JSON.stringify(result), /"alice"|"fake"|"synthetic"|id_token/);
  online = false;
  const failed = await (await POST(request)).json();
  assert.equal(failed.google.profile,result.google.profile);
  assert.deepEqual(failed, { days: [], manage: false, syncFailed: true, google:failed.google });
});

test("normalized upload uses only newly imported whole days and strips untrusted labels and fields", async () => {
  const health = [{ date: "2026-04-01", steps: 0 }];
  const manual = { ...missing, date: "2026-02-02", note: "personal",
    workouts: [{ ...missing.workouts[0], date: "2026-02-02", type: "Personal name" }] };
  const additions = fitAdditions(health, [manual, manual, { ...health[0], steps: 50 },
    { date: "2025-03-01", steps: 3 }], "2026-05-01");
  assert.deepEqual(additions, [manual]);
  assert.doesNotMatch(JSON.stringify(uploadDays(additions)), /personal|2026-04-01/i);
  assert.equal(uploadDays(additions)[0].workouts?.[0].type, "Other");
  assert.equal(mergeFitDays(health, [health[0]], "2026-05-01"), undefined);
  await assert.rejects(syncBody(new Request(local, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify("x".repeat(530 * 1024)) })));
});

test("account sync is a single unchecked choice and deletion is independent of local clearing", () => {
  const s = syncCopy("en");
  const html = renderToStaticMarkup(createElement(FitRecovery, { locale: "en", days: [missing],
    remember: true, canSync: true, onRemember() {}, onMerge: () => true, onContinue() {} }));
  assert.ok(html.includes(s.consent));
  assert.equal(html.match(/type="checkbox"/g)?.length, 1);
  assert.doesNotMatch(html, /checked=|Remember combined/);
  const privacy = renderToStaticMarkup(createElement(Privacy, { locale: "en", onClear() {},
    sync: { hasHistory: true, remove() {} } }));
  assert.match(privacy, /Clear imported activity.*Delete synced history/);
});
