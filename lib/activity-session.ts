import type { Account, Tab } from "../app/Dashboard";
import { googleSnapshot } from "./google-refresh";
import { validDate } from "./import-data";
import type { Day } from "./recap";

const activityKey = "fit-activity-v1";
export const savedActivityKey = "fit-saved-activity-v1";
const tabKey = "fit-tab";
const fields = ["source","days","date","steps","missingSteps","meters","minutes","kcal","workouts","type","time",
  "google","fetchedAt","profile","localDates"];

function isTab(value: unknown): value is Tab {
  return value === "overview" || value === "workouts";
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
type Activity = Omit<Account,"tab">;
export type Retention = "saved" | "tab" | "fallback" | "memory";

function validActivity({source,days}: Activity, durable: boolean) {
  return (fileSource(source) || (!durable && source === "Google Health")) &&
    Array.isArray(days) && days.length > 0 && days.every(validDay);
}

function snapshot({ source, days, google }: Activity): Activity {
  const metadata = (source === "Google Health" || source === "Google Health + Takeout") && googleSnapshot(google, days);
  return metadata ? { source, days, google: metadata } : { source, days };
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

  function beginGoogle(tab: Tab) {
    // The active snapshot doubles as the rollback copy across the redirect.
    try {
      storage().setItem("fit-destination",tab);
    } catch { /* Sign-in still works without a return destination. */ }
  }

  // Keep navigation cheap even for a multi-year import.
  function selectTab(tab: Tab) {
    try { storage().setItem(tabKey,tab); } catch { /* Keep the in-memory tab. */ }
  }

  function save(account: Account, remember = true, mode: "import" | "google" | "refresh" = "import"): Retention | undefined {
    const {source,tab} = account;
    if (!validActivity(account,false)) return;
    // An import may have been reading for a while. Don't resurrect a recap
    // another tab has since forgotten, or overwrite its replacement.
    if (!isCurrent()) return;
    const raw = JSON.stringify(snapshot(account),fields);
    const persist = remember && fileSource(source) && !!device && (mode !== "refresh" || !!saved);
    // Refresh in place: don't clear the only copy before a successful write.
    if (mode !== "refresh") clearTab();
    removalFailed = false;
    if (persist) {
      try {
        device().setItem(savedActivityKey,raw);
        saved = raw;
        selectTab(tab);
        return "saved";
      } catch { if (mode === "refresh") return; }
    }
    let result: Retention = persist ? "fallback" : "tab";
    try {
      storage().setItem(activityKey,raw);
      selectTab(tab);
    } catch {
      if (mode === "refresh") return;
      result = "memory";
    }
    // A tab-only Google read must not remove another tab's saved import.
    try { if (mode === "import" || (mode === "refresh" && saved)) device?.().removeItem(savedActivityKey); }
    catch { removalFailed = !!saved; }
    saved = null;
    return result;
  }

  function readActivity(getStore: () => Store, key: string): Activity | undefined {
    try {
      const store = getStore();
      const raw = store.getItem(key);
      if (raw === null) return;
      try {
        const activity = JSON.parse(raw);
        if (validActivity(activity,key === savedActivityKey)) {
          if (key === savedActivityKey) saved = raw;
          return snapshot(activity);
        }
      } catch { /* Malformed snapshot. */ }
      store.removeItem(key);
    } catch { /* Try the other store independently. */ }
  }

  function restore(url: URL) {
    saved = null;
    removalFailed = false;
    const callback = url.hash === "#connected" || url.hash.startsWith("#error=");
    let view = url.searchParams.get("view");
    if (callback) {
      try {
        view = storage().getItem("fit-destination");
        storage().removeItem("fit-destination");
        storage().removeItem("fit-invite");
      } catch { /* No saved destination. */ }
    }
    // Restore on callbacks too: only a completed, accepted read can replace it.
    const activity = readActivity(storage,activityKey) ?? (device && readActivity(device,savedActivityKey));
    if (activity && !view) {
      try { view = storage().getItem(tabKey); } catch { /* Use the default tab. */ }
    }
    const tab: Tab = isTab(view) ? view : "overview";
    if (activity) selectTab(tab);
    return {callback,tab,activity,remembered:!!saved};
  }

  // A successful update in a sibling tab shouldn't take a matching dashboard
  // back to the landing page. Never adopt another profile or a replacement file.
  function newerGoogle(profile: string, fetchedAt: number) {
    if (!device || !saved) return;
    const previous = saved;
    const next = readActivity(device,savedActivityKey);
    if (next?.google?.profile === profile && next.google.fetchedAt > fetchedAt) return next;
    saved = previous;
  }

  return {clear,beginGoogle,save,selectTab,restore,isCurrent,newerGoogle,get removalFailed() { return removalFailed; }};
}

export const activitySession = createActivitySession(() => window.sessionStorage, () => window.localStorage);
