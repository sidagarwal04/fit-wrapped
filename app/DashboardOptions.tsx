import { useEffect, useId, useRef, useState } from "react";
import { Ellipsis, History, Link2, ShieldCheck, Upload, type LucideIcon } from "lucide-react";
import { copy } from "../lib/copy";
import type { Source } from "../lib/recap";
import { recoveryCopy } from "../lib/recovery-copy";

type Option = "apple" | "google" | "recovery" | "privacy";

export default function DashboardOptions({ locale, source, configured, reconnect, canRecover, onSelect }: {
  locale:string; source:Source; configured:boolean; reconnect:boolean; canRecover:boolean; onSelect:(option:Option)=>void;
}) {
  const t = copy(locale);
  const actions: [Option, string, LucideIcon][] = [["apple", t.importApple, Upload]];
  if (configured && (source === "Takeout" || source === "Apple Health")) {
    actions.push(["google", t.connect, Link2]);
  } else if (configured && reconnect) {
    actions.push(["google", t.reconnect, Link2]);
  }
  if (canRecover) actions.push(["recovery", recoveryCopy(locale).title, History]);
  actions.push(["privacy", t.privacy, ShieldCheck]);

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

  return <div className="dashboard-options" ref={root} onKeyDown={e => {
    const count = actions.length;
    if (e.key === "ArrowDown") setIndex(((index ?? -1) + 1) % count);
    else if (e.key === "ArrowUp") setIndex(((index ?? 0) + count - 1) % count);
    else if (open && e.key === "Home") setIndex(0);
    else if (open && e.key === "End") setIndex(count - 1);
    else if (open && (e.key === "Escape" || e.key === "Tab")) close();
    else return;
    if (e.key !== "Tab") e.preventDefault();
  }}>
    <button className="action" ref={trigger} id={id} aria-label={t.moreOptions} title={t.moreOptions}
      aria-haspopup="menu" aria-expanded={open} aria-controls={`${id}-menu`} onClick={() => setIndex(open ? null : 0)}>
      <Ellipsis aria-hidden="true"/>
    </button>
    <div ref={menu} role="menu" hidden={!open} id={`${id}-menu`} aria-labelledby={id}>
      {actions.map(([option,label,Icon]) =>
        <button key={option} role="menuitem" tabIndex={-1} aria-haspopup="dialog" onClick={() => { close(); onSelect(option); }}>
          <Icon size={17} aria-hidden="true"/>{label}
        </button>)}
    </div>
  </div>;
}
