import { useEffect, useId, useRef, useState } from "react";
import { Ellipsis, History, Link2, RefreshCw, ShieldCheck, Upload, type LucideIcon } from "lucide-react";
import { copy } from "../lib/copy";
import type { Source } from "../lib/recap";
import { recoveryCopy } from "../lib/recovery-copy";

type Option = "apple" | "google" | "recovery" | "privacy";

export function lastUpdated(locale: string, fetchedAt: number, now: number) {
  const elapsed = Math.max(0, now - fetchedAt);
  const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const time = elapsed < 60_000 ? format.format(0, "second")
    : elapsed < 3_600_000 ? format.format(-Math.floor(elapsed / 60_000), "minute")
    : elapsed < 86_400_000 ? format.format(-Math.floor(elapsed / 3_600_000), "hour")
    : format.format(-Math.floor(elapsed / 86_400_000), "day");
  return copy(locale).updated.replace("{time}", time);
}

export default function DashboardOptions({ locale, source, configured, fetchedAt, onSelect }: {
  locale:string; source:Source; configured:boolean; fetchedAt?:number; onSelect:(option:Option)=>void;
}) {
  const t = copy(locale);
  const google = source === "Google Health" || source === "Google Health + Takeout";
  const actions: [Option, string, LucideIcon][] = [["apple", t.importApple, Upload]];
  if (configured && google) actions.unshift(["google", t.refresh, RefreshCw]);
  if (configured && !google) actions.push(["google", t.connect, Link2]);
  if (google) actions.push(["recovery", recoveryCopy(locale).title, History]);
  actions.push(["privacy", t.privacy, ShieldCheck]);

  const [index,setIndex] = useState<number | null>(null);
  const [openedAt,setOpenedAt] = useState(0);
  const open = index !== null;
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();
  const updated = google && open && fetchedAt ? lastUpdated(locale, fetchedAt, openedAt) : undefined;

  useEffect(() => {
    if (index !== null) menu.current?.querySelectorAll("button")[index]?.focus();
  },[index]);

  useEffect(() => {
    if (!open) return;
    function dismiss(event:Event) {
      if (!root.current?.contains(event.target as Node)) setIndex(null);
    }
    document.addEventListener("pointerdown",dismiss);
    document.addEventListener("focusin",dismiss);
    return () => {
      document.removeEventListener("pointerdown",dismiss);
      document.removeEventListener("focusin",dismiss);
    };
  },[open]);

  function close() {
    setIndex(null);
    trigger.current?.focus();
  }
  function focusItem(next: number) {
    if (!open) setOpenedAt(Date.now());
    setIndex(next);
  }

  return <div className="dashboard-options" ref={root} onKeyDown={e => {
    const count = actions.length;
    if (e.key === "ArrowDown") focusItem(((index ?? -1) + 1) % count);
    else if (e.key === "ArrowUp") focusItem(((index ?? 0) + count - 1) % count);
    else if (open && e.key === "Home") setIndex(0);
    else if (open && e.key === "End") setIndex(count - 1);
    else if (open && (e.key === "Escape" || e.key === "Tab")) close();
    else return;
    if (e.key !== "Tab") e.preventDefault();
  }}>
    <button className="action" ref={trigger} id={id} aria-label={t.moreOptions} title={t.moreOptions}
      aria-haspopup="menu" aria-expanded={open} aria-controls={`${id}-menu`} onClick={() => open ? close() : focusItem(0)}>
      <Ellipsis aria-hidden="true"/>
    </button>
    <div ref={menu} role="menu" hidden={!open} id={`${id}-menu`} aria-labelledby={id}>
      {actions.map(([option,label,Icon]) =>
        <button key={option} role="menuitem" tabIndex={-1} aria-haspopup="dialog" aria-label={label}
          aria-describedby={option === "google" && updated ? `${id}-updated` : undefined}
          onClick={() => { close(); onSelect(option); }}>
          <Icon size={17} aria-hidden="true"/><span>{label}
            {option === "google" && updated && <small id={`${id}-updated`}>{updated}</small>}
          </span>
        </button>)}
    </div>
  </div>;
}
