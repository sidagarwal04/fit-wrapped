import type { Account } from "../app/Dashboard";
import { googleSnapshot, refreshedActivity } from "./google-refresh";

// A browser preference, not a grant. The server requires the matching
// encrypted HttpOnly cookie and checks the live Health identity on every read.
export type ReturnLink = { id: string; profile: string };
export const returnKey = "fit-return-v1";
const intent = "fit-return-choice";
const endpoint = "/api/google/return";
const valid = (s: unknown) => typeof s === "string" && /^[\w-]{43}$/.test(s);

export function chooseReturn(checked: boolean) {
  try {
    if (checked) sessionStorage.setItem(intent,"yes");
    else sessionStorage.removeItem(intent);
  } catch { /* No tab storage, no automatic connection. */ }
}

export function consumeChoice() {
  try {
    const checked = sessionStorage.getItem(intent) === "yes";
    sessionStorage.removeItem(intent);
    return checked;
  } catch { return false; }
}

export function readLink(): ReturnLink | undefined {
  try {
    const data = JSON.parse(localStorage.getItem(returnKey) ?? "null");
    if (valid(data?.id) && valid(data?.profile)) return { id:data.id, profile:data.profile };
  } catch { /* Missing or inaccessible browser preferences. */ }
}

export function saveLink(id: string, profile: string) {
  if (!valid(id) || !valid(profile)) return;
  try {
    localStorage.setItem(returnKey,JSON.stringify({id,profile}));
    return {id,profile};
  } catch { /* Keep the successful manual import. */ }
}

export async function forgetLink(id: string) {
  let removed = true;
  try {
    if (readLink()?.id === id) localStorage.removeItem(returnKey);
  } catch { removed = false; }
  const response = await fetch(endpoint, { method:"DELETE", headers:{"x-fit-return":id},
    redirect:"error", keepalive:true, signal:AbortSignal.timeout(10000) });
  if (!response.ok || !removed) throw new Error("Unable to forget connection");
}

export function fresh(at: number | undefined, now: number) {
  return !!at && now >= at && now - at < 60_000 && new Date(now).toDateString() === new Date(at).toDateString();
}

export async function readReturn(link: ReturnLink, previous?: Account) {
  const response = await fetch(endpoint, {
    method:"POST", cache:"no-store", redirect:"error", signal:AbortSignal.timeout(30000),
    headers:{"x-fit-return":link.id,"x-fit-profile":link.profile,"x-timezone-offset":String(new Date().getTimezoneOffset())},
  });
  if (response.status === 401) return "expired";
  if (!response.ok) return;
  const data = await response.json();
  if (!Array.isArray(data.days) || !data.days.length || data.emptyHealth || data.syncFailed) return;
  const google = googleSnapshot({...data.google, localDates:[]},data.days);
  if (!google || google.profile !== link.profile || (previous?.google && google.fetchedAt <= previous.google.fetchedAt)) return;
  const {activity,replace} = refreshedActivity(previous,data.days,google,data.recovered);
  if (!replace) return activity;
}

export function watchReturns(wake: () => void) {
  function visible() { if (document.visibilityState === "visible") wake(); }
  window.addEventListener("pageshow",visible);
  window.addEventListener("focus",visible);
  document.addEventListener("visibilitychange",visible);
  visible();
  return () => {
    window.removeEventListener("pageshow",visible);
    window.removeEventListener("focus",visible);
    document.removeEventListener("visibilitychange",visible);
  };
}
