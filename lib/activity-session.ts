import type { Account, Tab } from "../app/Dashboard";
import { validDate } from "./import-data";
import type { Day } from "./recap";

const activityKey = "fit-activity-v1";
export const savedActivityKey = "fit-saved-activity-v1";
const tabKey = "fit-tab";
const fields = ["source","days","date","steps","missingSteps","meters","minutes","kcal","workouts","type","time"];

function isTab(value: unknown): value is Tab {
  return value === "overview" || value === "workouts" || value === "matchups";
}

export function fileSource(source: unknown) {
  return source === "Takeout" || source === "Apple Health" || source === "Google Health + Takeout";
}

function metric(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function validDay(day: Day) {
  if (!day || typeof day.date !== "string" || !validDate(day.date)) return false;
  if (!Number.isSafeInteger(day.steps) || day.steps < 0) return false;
  if (day.missingSteps !== undefined && typeof day.missingSteps !== "boolean") return false;
  if ([day.meters,day.minutes,day.kcal].some(n => n !== undefined && !metric(n))) return false;
  if (day.workouts === undefined) return true;
  return Array.isArray(day.workouts) && day.workouts.every(w =>
    w && w.date === day.date && typeof w.type === "string" && w.type.trim() && metric(w.minutes) &&
    (w.time === undefined || typeof w.time === "string") &&
    [w.meters,w.steps,w.kcal].every(n => n === undefined || metric(n)));
}

type Store = Pick<Storage,"getItem" | "setItem" | "removeItem">;
type Activity = Pick<Account,"source" | "days">;
export type Retention = "saved" | "tab" | "fallback" | "memory";

function validActivity({source,days}: Activity, durable: boolean) {
  return (fileSource(source) || (!durable && source === "Google Health")) &&
    Array.isArray(days) && days.length > 0 && days.every(validDay);
}

// Resolve both stores lazily: even accessing the properties can throw.
export function createActivitySession(storage: () => Store, device?: () => Store) {
  // A remembered import lives in ONE store. Keeping a second copy in sessionStorage
  // would resurrect it after another tab cleared or replaced it.
  let saved: string | null = null;
  let removalFailed = false;

  function clearTab() {
    try {
      const store = storage();
      for (const key of [activityKey,tabKey,"fit-invite","fit-destination"]) store.removeItem(key);
      return true;
    } catch { return false; }
  }

  function isCurrent() {
    if (!saved) return true;
    try { return device?.().getItem(savedActivityKey) === saved; }
    catch { return false; }
  }

  function clear() {
    const tabCleared = clearTab();
    const previous = saved;
    saved = null;
    try {
      // Never delete another tab's newer import or an unrelated saved recap.
      if (previous && device && device().getItem(savedActivityKey) === previous) device().removeItem(savedActivityKey);
      return tabCleared && !removalFailed;
    } catch { return false; }
  }

  function beginGoogle(tab: Tab, invite?: string) {
    clearTab();
    try {
      if (invite) storage().setItem("fit-invite",invite);
      storage().setItem("fit-destination",tab);
    } catch { /* Sign-in still works without a return destination. */ }
  }

  // Keep navigation cheap even for a multi-year import.
  function selectTab(tab: Tab) {
    try { storage().setItem(tabKey,tab); } catch { /* Keep the in-memory tab. */ }
  }

  function save({source,days,tab}: Account, remember = true): Retention | undefined {
    if (!validActivity({source,days},false)) return;
    // An import may have been reading for a while. Don't resurrect a recap
    // another tab has since forgotten, or overwrite its replacement.
    if (!isCurrent()) return;
    const raw = JSON.stringify({source,days},fields);
    const persist = remember && fileSource(source) && !!device;
    clearTab();
    removalFailed = false;
    if (persist) {
      try {
        device().setItem(savedActivityKey,raw);
        saved = raw;
        selectTab(tab);
        return "saved";
      } catch { /* Quota or blocked storage: keep the new data in this tab. */ }
    }
    // Commit a replacement only after parsing succeeds. A successful Google
    // connection always starts fresh, never merging with a previous account.
    try { device?.().removeItem(savedActivityKey); }
    catch { removalFailed = !!saved; }
    saved = null;
    try {
      storage().setItem(activityKey,raw);
      selectTab(tab);
      return persist ? "fallback" : "tab";
    } catch { return "memory"; }
  }

  function readActivity(getStore: () => Store, key: string): Activity | undefined {
    try {
      const store = getStore();
      const raw = store.getItem(key);
      if (raw === null) return;
      try {
        const {source,days} = JSON.parse(raw);
        if (validActivity({source,days},key === savedActivityKey)) {
          if (key === savedActivityKey) saved = raw;
          return {source,days};
        }
      } catch { /* Malformed snapshot. */ }
      store.removeItem(key);
    } catch { /* Try the other store independently. */ }
  }

  function restore(url: URL) {
    saved = null;
    removalFailed = false;
    const callback = url.hash === "#connected" || url.hash.startsWith("#error=");
    let invite = url.searchParams.get("invite") || undefined;
    let view = url.searchParams.get("view");
    let activity: Activity | undefined;
    if (callback) {
      try {
        invite = storage().getItem("fit-invite") || undefined;
        view = storage().getItem("fit-destination");
      } catch { /* No saved destination. */ }
      clearTab();
    } else {
      // Legacy snapshots and opt-outs remain private to their original tab.
      activity = readActivity(storage,activityKey) ?? (device && readActivity(device,savedActivityKey));
      if (activity && !invite && !view) {
        try { view = storage().getItem(tabKey); } catch { /* Default to Overview. */ }
      }
    }
    const tab: Tab = invite ? "matchups" : isTab(view) ? view : "overview";
    if (activity) selectTab(tab);
    return {callback,invite,tab,activity,remembered:!!saved};
  }

  return {clear,beginGoogle,save,selectTab,restore,isCurrent,get removalFailed() { return removalFailed; }};
}

export const activitySession = createActivitySession(() => window.sessionStorage, () => window.localStorage);
