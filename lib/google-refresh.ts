import type { Account } from "../app/Dashboard";
import { fitAdditions } from "./fit-recovery";
import type { Day } from "./recap";

// Only dates explicitly added from a local ZIP are eligible for carryover.
// Account-synced history is read anew on sign-in, never copied back from a cache.
export type GoogleSnapshot = {
  fetchedAt: number;
  profile?: string;
  localDates: string[];
};

export function googleSnapshot(value: GoogleSnapshot | undefined, days: Day[]): GoogleSnapshot | undefined {
  if (!value || !Number.isSafeInteger(value.fetchedAt) || value.fetchedAt <= 0 ||
      value.fetchedAt > 8.64e15) return;
  const { fetchedAt, profile, localDates } = value;
  const dates = new Set(days.map(day => day.date));
  if (typeof profile !== "string" || !/^[\w-]{43}$/.test(profile) ||
      !Array.isArray(localDates) || !localDates.every(date => dates.has(date))) {
    // Missing provenance is not a reason to discard a readable legacy recap.
    return { fetchedAt, localDates: [] };
  }
  return { fetchedAt, profile, localDates };
}

export function refreshedActivity(previous: Omit<Account, "tab"> | undefined, days: Day[],
  google: GoogleSnapshot, recovered: boolean, today?: string) {
  const prior = previous?.google;
  const dates = new Set(prior?.localDates);
  const local = previous?.days.filter(day => dates.has(day.date)) ?? [];
  // A year change or incompatible snapshot needs a deliberate replacement,
  // just like selecting another profile. Never infer provenance from totals.
  const replace = !!previous && (!prior?.profile || prior.profile !== google.profile ||
    fitAdditions([], local, today).length !== local.length);
  const additions = replace ? [] : fitAdditions(days, local, today);
  const source = recovered || additions.length ? "Google Health + Takeout" : "Google Health";
  const activity: Omit<Account, "tab"> = {
    source, days: [...days, ...additions].sort((a,b) => a.date.localeCompare(b.date)),
    google: { ...google, localDates: additions.map(day => day.date) },
  };
  return { activity, replace };
}
