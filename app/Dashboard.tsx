"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Activity, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Dumbbell, Flame, Footprints, History, LayoutDashboard, Medal, Play, Route, Sparkles, Timer, Upload, Users } from "lucide-react";
import { summarize, type Day, type Source } from "../lib/recap";
import { achievements } from "../lib/achievements";
import { buckets, highlights, periods, type Unit } from "../lib/periods";
import { copy } from "../lib/copy";
import { recoveryCopy } from "../lib/recovery-copy";
import { limitName, nameLabels, personalWrap } from "../lib/personalization";
import type { Design } from "../lib/artwork";
import Achievements from "./Achievements";
import styles from "./wrapName.module.css";

const Story = dynamic(() => import("./Story"));
const StoryCover = dynamic(() => import("./StoryCover"));
const Workouts = dynamic(() => import("./Workouts"));
const Matchups = dynamic(() => import("./Matchups"));
const tabs = { overview:LayoutDashboard, workouts:Dumbbell, matchups:Users };
export type Tab = keyof typeof tabs;
export type Account = { days:Day[]; source:Exclude<Source,"Demo">; tab:Tab; invite?:string };
const icons = [Footprints,Timer,Route,Dumbbell,Flame,Activity,Medal,Sparkles];

function GoogleSourceMenu({ source, importLabel, onImport }: {
  source:string; importLabel:string; onImport:()=>void;
}) {
  const [open,setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    function dismiss(event:Event) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown",dismiss);
    document.addEventListener("focusin",dismiss);
    return () => {
      document.removeEventListener("pointerdown",dismiss);
      document.removeEventListener("focusin",dismiss);
    };
  },[open]);

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  return <div className="source-menu" ref={root} onKeyDown={e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
    } else if (open && (e.key === "Escape" || e.key === "Tab")) {
      if (e.key === "Escape") e.preventDefault();
      close();
    }
  }}>
    <button className="source-tag" ref={trigger} id={id} aria-haspopup="menu" aria-expanded={open}
      aria-controls={open ? `${id}-menu` : undefined} onClick={() => setOpen(!open)}>
      {source}<ChevronDown size={15} aria-hidden="true"/>
    </button>
    {open && <div role="menu" id={`${id}-menu`} aria-labelledby={id}>
      <button role="menuitem" tabIndex={-1} autoFocus aria-haspopup="dialog" onClick={() => { close(); onImport(); }}>
        <Upload size={17} aria-hidden="true"/>{importLabel}
      </button>
    </div>}
  </div>;
}

export default function Dashboard({ account, locale, selectTab, change, onRecover }: {
  account:Account; locale:string; selectTab:(tab:Tab)=>void; change:(panel:"data" | "import")=>void;
  onRecover?:()=>void;
}) {
  const {days, source, invite, tab} = account;
  const t = copy(locale);
  const [unit,setUnit] = useState<Unit>("year");
  const [anchor,setAnchor] = useState(days.at(-1)?.date ?? "");
  const [playing,setPlaying] = useState(false);
  // Personalization (including decoded photos) never enters the saved activity session.
  const [nameInput,setNameInput] = useState("");
  const [designs,setDesigns] = useState<Record<string, Design | undefined>>({});
  const [nameLabel,nameHint] = nameLabels(locale);
  const ranges = useMemo(() => periods(days, unit, locale, t),[days,unit,locale,t]);
  const singleYear = unit === "year" && ranges.length === 1;
  const i = Math.max(0,ranges.findIndex(r => anchor >= r.from && anchor <= r.to));
  const period = ranges[i];
  const selected = useMemo(() => days.filter(d => d.date >= period.from && d.date <= period.to),[days,period]);
  const data = useMemo(() => summarize(selected,period),[selected,period]);
  const earned = useMemo(() => data ? achievements(data,unit,locale,t) : [],[data,unit,locale,t]);
  const result = useMemo(() => data && highlights(data,period.label,locale,t),[data,period,locale,t]);
  const wrapId = `${unit}:${period?.from}`;
  const design = designs[wrapId];
  const {name,cover,cards} = useMemo(() => personalWrap(result?.cards ?? [],nameInput,design),[result,nameInput,design]);
  const chart = useMemo(() => data ? buckets(data,unit,locale) : [],[data,unit,locale]);
  const max = Math.max(...chart.map(x => x.steps ?? 0),1);
  const fmt = (n:number) => n.toLocaleString(locale);
  const sourceName = source === "Local" ? t.data : source;

  return <main className="dash shell">
    <div className="dash-nav">
      <nav>{(Object.keys(tabs) as Tab[]).map(name => {
        const Icon = tabs[name];
        return <button key={name} aria-pressed={tab === name} onClick={() => selectTab(name)}>
          <Icon size={18}/>{t[name]}
        </button>;
      })}</nav>
      {source === "Google Health" ?
        <GoogleSourceMenu source={source} importLabel={t.upload} onImport={() => change("import")}/> :
        <button className="source-tag" aria-haspopup="dialog" onClick={() => change("data")}>{sourceName}<ChevronDown size={15}/></button>}
    </div>
    {onRecover && <button className="fit-recover" aria-haspopup="dialog" onClick={onRecover}>
      <History size={16} aria-hidden="true"/>{recoveryCopy(locale).title}
    </button>}
    {tab === "matchups" ? <Matchups days={days} source={source} locale={locale} invite={invite}/> :
      <>
        <div className="dash-title" style={singleYear ? {marginBottom:18} : undefined}>
          <h1>{tab === "workouts" ? t.workouts : t.summary}</h1>
          <div className="period-switch">
            {(["week","month","year"] as const).map(key =>
              <button key={key} aria-pressed={unit === key} onClick={() => setUnit(key)}>{t[key]}</button>)}
          </div>
        </div>
        {!singleYear && <div className="period">
          <button aria-label={t.previous} disabled={i+1 === ranges.length} onClick={() => setAnchor(ranges[i+1].from)}><ChevronLeft size={19}/></button>
          <label className="picker"><CalendarDays size={17}/>{period.label}
            <ChevronDown size={16}/><select aria-label={t.range} value={period.from} onChange={e => setAnchor(e.target.value)}>
              {ranges.map(r => <option key={r.from} value={r.from}>{r.label}</option>)}
            </select>
          </label>
          <button aria-label={t.next} disabled={!i} onClick={() => setAnchor(ranges[i-1].from)}><ChevronRight size={19}/></button>
        </div>}
        {tab === "workouts" ? <Workouts locale={locale} days={selected} period={period.label} week={unit === "week" ? period : undefined}/> :
          !data || !result ? <p>{t.empty}</p> :
          <div className="summary-grid">
            <div className="metrics">
              {result.metrics.map(({label,value},i) => {
                const Icon = icons[i];
                return <section key={i}>
                  <span><i className={`tone tone-${i%4}`}><Icon size={20}/></i>{label}</span>
                  <strong>{value ?? "—"}</strong>
                </section>;
              })}
            </div>
            <section className="wrap-preview">
              <div className="wrap-cover"><StoryCover card={cover}/></div>
              <div className="wrap-details">
                <span>{sourceName} · {period.label}</span>
                <h2>{!name ? "Fit Wrapped" : locale === "en" ? <><bdi>{name}</bdi>’s Fitness Wrapped</> : <><bdi>{name}</bdi> · Fit Wrapped</>}</h2>
                <p>{t.tracked}: {fmt(data.days.length)}</p>
                <div className={styles.field}>
                  <label htmlFor="wrap-name">{nameLabel}</label>
                  <input id="wrap-name" dir="auto" autoComplete="off" spellCheck={false} aria-describedby="wrap-name-hint"
                    value={nameInput} onChange={e => setNameInput(limitName(e.target.value))} onBlur={() => setNameInput(name)}/>
                  <small id="wrap-name-hint">{nameHint}</small>
                </div>
                <button onClick={() => setPlaying(true)} aria-haspopup="dialog" className="action"><Play fill="currentColor"/>{t.play}</button>
              </div>
            </section>
            <Achievements earned={earned} period={period.label} t={t}/>
            {!!chart.length && <section className="trend">
              <h2>{t.trend}</h2>
              <div className="chart">
                {chart.map(({steps,label},idx) => steps == null ?
                  <div key={idx}><small>{label}</small></div> :
                  <div key={idx} tabIndex={0} aria-label={`${label}: ${fmt(steps)}`}>
                    <span>{label}: {fmt(steps)}</span>
                    <i style={{height:`${100*steps/max}%`}}/>
                    <small>{idx%Math.ceil(chart.length/10) === 0 ? label : ""}</small>
                  </div>)}
              </div>
            </section>}
            {playing && <Story cards={cards} close={() => setPlaying(false)} t={t}
              applyDesign={next => setDesigns(previous => ({ ...previous, [wrapId]: next }))}/>}
          </div>}
      </>}
  </main>;
}
