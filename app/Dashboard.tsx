"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Activity, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Dumbbell, Flame, Footprints, LayoutDashboard, Medal, Play, Route, Sparkles, Timer } from "lucide-react";
import { summarize, type Day, type Source } from "../lib/recap";
import type { GoogleSnapshot } from "../lib/google-refresh";
import { achievements } from "../lib/achievements";
import { buckets, highlights, periods, type Unit } from "../lib/periods";
import { copy } from "../lib/copy";
import { limitName, nameLabels, personalWrap } from "../lib/personalization";
import type { Design } from "../lib/artwork";
import Achievements from "./Achievements";
import DashboardOptions, { type DashboardAction } from "./DashboardOptions";
import styles from "./wrapName.module.css";

const Story = dynamic(() => import("./Story"));
const StoryCover = dynamic(() => import("./StoryCover"));
const Workouts = dynamic(() => import("./Workouts"));
const tabs = { overview:LayoutDashboard, workouts:Dumbbell };
export type Tab = keyof typeof tabs;
export type Account = { days:Day[]; source:Source; tab:Tab; google?:GoogleSnapshot };
const icons = [Footprints,Timer,Route,Dumbbell,Flame,Activity,Medal,Sparkles];

export default function Dashboard({ account, locale, selectTab, configured, onAction }: {
  account:Account; locale:string; selectTab:(tab:Tab)=>void;
  configured:boolean; onAction:(action:DashboardAction)=>void;
}) {
  const {days, tab} = account;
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

  return <main className="dash shell">
    <div className="dash-title" style={singleYear ? {marginBottom:18} : undefined}>
      <div className="dash-nav">
        <nav>{(Object.keys(tabs) as Tab[]).map(name => {
          const Icon = tabs[name];
          return <button key={name} aria-pressed={tab === name} onClick={() => selectTab(name)}>
            <Icon size={18}/>{t[name]}
          </button>;
        })}</nav>
        <h1>{tab === "workouts" ? t.workouts : t.summary}</h1>
      </div>
      <div className="dash-controls">
        <DashboardOptions locale={locale} source={account.source} configured={configured}
          fetchedAt={account.google?.fetchedAt} onSelect={onAction}/>
        <div className="period-switch">
          {(["week","month","year"] as const).map(key =>
            <button key={key} aria-pressed={unit === key} onClick={() => setUnit(key)}>{t[key]}</button>)}
        </div>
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
            <span>{period.label}</span>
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
        {playing && <Story cards={cards} close={() => setPlaying(false)} locale={locale}
          applyDesign={next => setDesigns(previous => ({ ...previous, [wrapId]: next }))}/>}
      </div>}
  </main>;
}
