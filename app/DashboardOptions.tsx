import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, History, Link2, RefreshCw, Upload, type LucideIcon } from "lucide-react";
import { copy } from "../lib/copy";
import type { Source } from "../lib/recap";
import { recoveryCopy } from "../lib/recovery-copy";

export type DashboardAction = "apple" | "google" | "recovery";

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
  locale:string; source:Source; configured:boolean; fetchedAt?:number; onSelect:(option:DashboardAction)=>void;
}) {
  const t = copy(locale);
  const google = source === "Google Health" || source === "Google Health + Takeout";
  const refresh = configured && google;
  const actions: [DashboardAction, string, LucideIcon][] = [["apple", t.importApple, Upload]];
  if (configured && !google) actions.push(["google", t.connect, Link2]);
  if (google) actions.push(["recovery", recoveryCopy(locale).title, History]);

  const [now,setNow] = useState<number>();
  const updatedId = useId();
  useEffect(() => {
    if (!refresh || !fetchedAt) return;
    function tick() { setNow(Date.now()); }
    tick();
    const timer = window.setInterval(tick,60_000);
    return () => window.clearInterval(timer);
  },[refresh,fetchedAt]);
  const updated = fetchedAt && now ? lastUpdated(locale,fetchedAt,now) : undefined;

  return <div className="dashboard-options">
    {refresh && <button className="dashboard-refresh" aria-haspopup="dialog" aria-label={t.refresh}
      aria-describedby={updated ? updatedId : undefined} onClick={() => onSelect("google")}>
      <RefreshCw size={18} aria-hidden="true"/>
      <span>{t.refresh}{updated && <small id={updatedId}>{updated}</small>}</span>
    </button>}
    <OptionsMenu label={t.moreOptions} compact={refresh} actions={actions} onSelect={onSelect}/>
  </div>;
}

function OptionsMenu({ label, compact, actions, onSelect }: {
  label:string; compact:boolean; actions:[DashboardAction, string, LucideIcon][]; onSelect:(option:DashboardAction)=>void;
}) {
  const [index,setIndex] = useState<number | null>(null);
  const open = index !== null;
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();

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

  return <div className="dashboard-dropdown" ref={root} onKeyDown={e => {
    const count = actions.length;
    if (e.key === "ArrowDown") setIndex(((index ?? -1) + 1) % count);
    else if (e.key === "ArrowUp") setIndex(((index ?? 0) + count - 1) % count);
    else if (open && e.key === "Home") setIndex(0);
    else if (open && e.key === "End") setIndex(count - 1);
    else if (open && (e.key === "Escape" || e.key === "Tab")) close();
    else return;
    if (e.key !== "Tab") e.preventDefault();
  }}>
    <button ref={trigger} id={id} aria-label={label} title={compact ? label : undefined}
      aria-haspopup="menu" aria-expanded={open} aria-controls={`${id}-menu`} onClick={() => open ? close() : setIndex(0)}>
      {!compact && label}<ChevronDown size={18} aria-hidden="true"/>
    </button>
    <div ref={menu} role="menu" hidden={!open} id={`${id}-menu`} aria-labelledby={id}>
      {actions.map(([option,label,Icon]) =>
        <button key={option} role="menuitem" tabIndex={-1} aria-haspopup="dialog" aria-label={label}
          onClick={() => { close(); onSelect(option); }}>
          <Icon size={17} aria-hidden="true"/><span>{label}</span>
        </button>)}
    </div>
  </div>;
}
