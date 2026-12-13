import type { Day } from "./recap";
import { uploadDays } from "./sync-data";

// This capability exists only in the signed-in tab's memory. Never serialize
// it with the activity snapshot, and never reattach it to a restored import.
export type SyncSession = { ticket: string; tag: string; hasHistory: boolean };

export async function updateHistory(session: SyncSession,
  change: { action: "save"; additions: Day[]; consent: true } | { action: "remove" }) {
  const { ticket } = session;
  const body = change.action === "save"
    ? { action: change.action, consent: change.consent, days: uploadDays(change.additions), ticket }
    : { action: change.action, ticket };
  const response = await fetch("/api/google", {
    method: "PATCH", headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(15000), redirect: "error",
  });
  if (!response.ok) throw new Error("Sync failed");
  const result = await response.json();
  if (!result.ticket || result.hasHistory !== (change.action === "save")) throw new Error("Sync failed");
  return { ...session, ticket: result.ticket, hasHistory: result.hasHistory };
}

export function closeSync(session: SyncSession) {
  // The cookie alone grants no access even if clearing it fails offline.
  void fetch("/api/google", {
    method: "PATCH", headers: { "Content-Type": "application/json", "x-fit-session": session.tag },
    body: JSON.stringify({ action: "exit" }), keepalive: true,
  }).catch(() => {});
}
