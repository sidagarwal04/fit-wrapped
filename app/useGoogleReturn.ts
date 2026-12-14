import { useEffect, useEffectEvent, useRef, useState } from "react";
import { activitySession } from "../lib/activity-session";
import { forgetLink, fresh, readLink, readReturn, returnKey, saveLink, watchReturns, type ReturnLink } from "../lib/return-client";
import type { Account } from "./Dashboard";

type Options = {
  enabled: boolean;
  account?: Account;
  paused: boolean;
  apply: (next: Omit<Account,"tab">) => boolean;
  removalFailed: () => void;
};

export function useGoogleReturn({ enabled, account, paused, apply, removalFailed }: Options) {
  const [link,setLink] = useState<ReturnLink>();
  const [status,setStatus] = useState<"reading" | "failed" | "reconnect">();
  const revision = useRef(0);
  const attempt = useRef<number>(0);
  const reading = useRef(false);
  // Playback and exports have their own modal and must keep a stable deck.
  const current = useEffectEvent(() => ({account,paused:paused || !!document.querySelector("dialog[open]"),apply}));

  function discard(id: string) {
    void forgetLink(id).catch(removalFailed);
  }

  function disconnect(forget = true) {
    revision.current++;
    if (forget && link) discard(link.id);
    setLink(undefined);
    setStatus(undefined);
  }

  // Activate only after the user accepts the import, never on a pending
  // account switch. Failed writes must not leave an active connection.
  function accept(profile: string | undefined, optedIn: boolean, id?: string) {
    const old = readLink();
    // An ordinary manual refresh of this profile doesn't need another grant.
    const next = enabled && optedIn && id && profile ? saveLink(id,profile)
      : enabled && !optedIn && old?.profile === profile ? old : undefined;
    if (old && old.id !== next?.id) discard(old.id);
    if (id && id !== next?.id) discard(id);
    revision.current++;
    setLink(next);
    setStatus(optedIn && !next ? "reconnect" : undefined);
  }

  function restore(activity?: Omit<Account,"tab">) {
    const saved = readLink();
    if (saved && (!activity || activity.google?.profile === saved.profile)) {
      setLink(saved);
      return saved;
    }
  }

  useEffect(() => {
    if (!link) return;
    function changed() {
      if (readLink()?.id !== link?.id) {
        revision.current++;
        setLink(undefined);
        setStatus(undefined);
      }
    }
    function storage(event: StorageEvent) {
      if (event.key === null || event.key === returnKey) changed();
    }
    async function wake() {
      const previous = current();
      const now = Date.now();
      if (!link || reading.current || previous.paused || !activitySession.isCurrent() ||
          (previous.account && previous.account.google?.profile !== link.profile) ||
          fresh(previous.account?.google?.fetchedAt,now) || fresh(attempt.current,now) ||
          readLink()?.id !== link.id) return;
      const version = revision.current;
      reading.current = true;
      attempt.current = now;
      setStatus("reading");
      const next = await readReturn(link,previous.account).catch(() => undefined);
      reading.current = false;
      if (revision.current !== version || readLink()?.id !== link.id) return;
      const latest = current();
      // Navigation between dashboard tabs is harmless. Replacing the days,
      // opening another flow or changing the saved recap invalidates this read.
      if (latest.paused || latest.account?.days !== previous.account?.days || !activitySession.isCurrent()) {
        setStatus(undefined);
      } else if (next === "expired") {
        try { localStorage.removeItem(returnKey); } catch { removalFailed(); }
        setLink(undefined);
        setStatus("reconnect");
      } else {
        setStatus(next && latest.apply(next) ? undefined : "failed");
      }
    }
    window.addEventListener("storage",storage);
    window.addEventListener("pageshow",changed);
    const stop = enabled ? watchReturns(wake) : undefined;
    return () => {
      revision.current++;
      window.removeEventListener("storage",storage);
      window.removeEventListener("pageshow",changed);
      stop?.();
    };
  },[enabled,link]);

  return { restore, accept, disconnect, discard, connected:!!link, status, link };
}
