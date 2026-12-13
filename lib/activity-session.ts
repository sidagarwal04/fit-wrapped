import type { Account, Tab } from "../app/Dashboard";
import { validDate } from "./import-data";
import type { Day } from "./recap";

const activityKey = "fit-activity-v1";
const tabKey = "fit-tab";
const fields = ["source","days","date","steps","missingSteps","meters","minutes","kcal","workouts","type","time"];

function isTab(value: unknown): value is Tab {
  return value === "overview" || value === "workouts" || value === "matchups";
}

function imported(source: unknown) {
  return source === "Google Health" || source === "Takeout" || source === "Apple Health";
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

type TabStorage = Pick<Storage,"getItem" | "setItem" | "removeItem">;

// Accessing sessionStorage itself can throw. Resolve it only inside browser events and effects.
export function createActivitySession(storage: () => TabStorage) {
  function clear() {
    try {
      const store = storage();
      for (const key of [activityKey,tabKey,"fit-invite","fit-destination"]) store.removeItem(key);
    } catch { /* Storage is optional. */ }
  }

  function beginGoogle(tab: Tab, invite?: string) {
    clear();
    try {
      if (invite) storage().setItem("fit-invite",invite);
      storage().setItem("fit-destination",tab);
    } catch { /* Sign-in still works without a return destination. */ }
  }

  // Keep navigation cheap even for a multi-year import.
  function selectTab(tab: Tab) {
    try { storage().setItem(tabKey,tab); } catch { /* Keep the in-memory tab. */ }
  }

  function save({source,days,tab}: Account) {
    clear(); // A failed replacement must not bring the previous account back on reload.
    if (!imported(source) || !days.length) return;
    try {
      storage().setItem(activityKey,JSON.stringify({source,days},fields));
      selectTab(tab);
    } catch { /* Large imports can exceed the tab's quota. */ }
  }

  function readActivity(store: TabStorage): Pick<Account,"source" | "days"> | undefined {
    const raw = store.getItem(activityKey);
    if (raw === null) return;
    const {source,days} = JSON.parse(raw);
    if (imported(source) && Array.isArray(days) && days.length && days.every(validDay)) {
      return {source,days};
    }
    clear();
  }

  function restore(url: URL) {
    const callback = url.hash === "#connected" || url.hash.startsWith("#error=");
    let invite = url.searchParams.get("invite") || undefined;
    let view = url.searchParams.get("view");
    let activity: Pick<Account,"source" | "days"> | undefined;
    try {
      const store = storage();
      if (callback) {
        invite = store.getItem("fit-invite") || undefined;
        view = store.getItem("fit-destination");
      } else {
        activity = readActivity(store);
        // An explicit but retired shortcut should open Overview, not a different saved tab.
        if (activity && !invite && !view) view = store.getItem(tabKey);
      }
    } catch { clear(); }
    if (callback) clear();
    const tab: Tab = invite ? "matchups" : isTab(view) ? view : "overview";
    if (activity) selectTab(tab);
    return {callback,invite,tab,activity};
  }

  return {clear,beginGoogle,save,selectTab,restore};
}

export const activitySession = createActivitySession(() => window.sessionStorage);
