import { createHmac } from "node:crypto";
import { createRemoteJWKSet, EncryptJWT, jwtDecrypt, jwtVerify, type JWTVerifyGetKey } from "jose";
import type { Day } from "./recap";
import { createSyncStore } from "./sync-store";

const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
const production = "https://fit-wrapped.netlify.app";
const localhost = "http://localhost:3000";
const issuer = "fit-wrapped:takeout:v1";
export const syncLifetime = 20 * 60;
export type SyncConfig =
  | { mode: "local"; client: string }
  | { mode: "host"; client: string; localClient?: string; key: Buffer };

// Never enable storage on deploy previews, arbitrary hosts, or a local build.
export function syncConfig(env = process.env): SyncConfig | undefined {
  const client = env.GOOGLE_CLIENT_ID;
  if (!client || !env.GOOGLE_CLIENT_SECRET) return;
  const origin = env.APP_ORIGIN || localhost;
  if (origin === localhost && env.FIT_SYNC_LOCAL === "true") return { mode: "local", client };
  if (origin !== production || (env.CONTEXT && env.CONTEXT !== "production") ||
      !/^[a-fA-F0-9]{64}$/.test(env.FIT_SYNC_KEY ?? "")) return;
  const localClient = env.FIT_SYNC_LOCAL_CLIENT_ID?.trim();
  return { mode: "host", client, key: Buffer.from(env.FIT_SYNC_KEY!, "hex"),
    localClient: localClient !== client ? localClient : undefined };
}

type Command = { binding: string } & (
  | { action: "open"; idToken: string; nonce: string; offset: number }
  | { action: "save"; ticket: string; consent: true; days: Day[] }
  | { action: "remove"; ticket: string }
);
type Result = { ticket: string; hasHistory: boolean; days: Day[] };

function requireValid(value: unknown): asserts value {
  if (!value) throw new Error("Sync unavailable");
}

export async function syncSubject(client: string, idToken: string, nonce: string, keys: JWTVerifyGetKey = googleKeys) {
  requireValid(typeof idToken === "string" && idToken.length < 8192 &&
    typeof nonce === "string" && /^fit-(sync|manage)-[A-Za-z0-9_-]{43}$/.test(nonce));
  const { payload } = await jwtVerify(idToken, keys, {
    algorithms: ["RS256"], issuer: ["accounts.google.com", "https://accounts.google.com"],
    audience: client, requiredClaims: ["sub", "exp", "nonce"], maxTokenAge: "5m",
  });
  requireValid(payload.nonce === nonce && payload.aud === client &&
    (payload.azp === undefined || payload.azp === client) &&
    typeof payload.sub === "string" && payload.sub.length > 0 && payload.sub.length <= 255);
  return payload.sub;
}

// Only the trusted host verifies Google identity and opens the account's blob.
// Never accept a subject, email, storage key, version or year from the browser.
export async function serveSync(
  key: Buffer, client: string, command: Command,
  store = createSyncStore(key), keys: JWTVerifyGetKey = googleKeys,
): Promise<Result> {
  const { binding } = command;
  requireValid(typeof binding === "string" && /^[A-Za-z0-9_-]{43}$/.test(binding));
  const sessionKey = createHmac("sha256", key).update(issuer).digest();
  let sub: string, today: string, expires: number, manage: boolean, version: string, hasHistory: boolean;
  let days: Day[] = [];
  if (command.action === "open") {
    const { idToken, nonce, offset } = command;
    sub = await syncSubject(client,idToken,nonce,keys);
    manage = nonce.startsWith("fit-manage-");
    requireValid(Number.isInteger(offset) && Math.abs(offset) <= 840);
    today = new Date(Date.now() - offset * 60000).toISOString().slice(0, 10);
    expires = Math.floor(Date.now() / 1000) + syncLifetime;
    const stored = await store.read(sub, today);
    version = stored.version;
    hasHistory = stored.hasHistory;
    if (!manage) days = stored.days;
  } else {
    requireValid(typeof command.ticket === "string" && command.ticket.length < 2048);
    const { payload } = await jwtDecrypt(command.ticket, sessionKey, {
      issuer, audience: client, requiredClaims: ["sub", "exp", "today", "version"],
      keyManagementAlgorithms: ["dir"], contentEncryptionAlgorithms: ["A256GCM"],
    });
    requireValid(payload.binding === binding && typeof payload.version === "string" &&
      typeof payload.today === "string" && payload.exp && payload.sub);
    sub = payload.sub;
    today = payload.today;
    expires = payload.exp;
    manage = payload.manage === true;
    if (command.action === "save" && command.consent === true && !manage) {
      version = await store.save(sub, today, payload.version, command.days);
      hasHistory = true;
    } else if (command.action === "remove") {
      version = await store.remove(sub, payload.version);
      hasHistory = false;
    } else throw new Error("Consent required");
  }
  const ticket = await new EncryptJWT({ binding, today, version, manage })
    .setProtectedHeader({ alg: "dir", enc: "A256GCM" }).setIssuer(issuer)
    .setAudience(client).setSubject(sub).setExpirationTime(expires).encrypt(sessionKey);
  return { ticket, hasHistory, days };
}

export async function runSync(config: SyncConfig, command: Command): Promise<Result> {
  if (config.mode === "host") return serveSync(config.key, config.client, command);
  // Fixed server-to-server endpoint, no redirects, cookies, Health token or local keys.
  const response = await fetch(`${production}/api/sync`, {
    method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(9000),
    headers: { "Content-Type": "application/json" }, body: JSON.stringify(command),
  });
  requireValid(response.ok);
  const result = await response.json();
  requireValid(typeof result.ticket === "string" && typeof result.hasHistory === "boolean" &&
    Array.isArray(result.days));
  return result;
}

// Bound even chunked requests before decoding. Never echo payloads or provider errors.
export async function syncBody(request: Request) {
  requireValid(request.headers.get("content-type") === "application/json" && request.body);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    requireValid(size <= 528 * 1024);
    chunks.push(value);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
