"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Activity, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Dumbbell, Flame, Footprints, LayoutDashboard, Medal, Play, Route, Sparkles, Target, Timer, Trophy, Users } from "lucide-react";
import { summarize, type Day, type Source } from "../lib/recap";
import { buckets, highlights, periods, type Unit } from "../lib/periods";
import { copy } from "../lib/copy";

const Story = dynamic(() => import("./Story"));
const Workouts = dynamic(() => import("./Workouts"));
const Goals = dynamic(() => import("./Goals"));
const Matchups = dynamic(() => import("./Matchups"));
const tabs = { overview:LayoutDashboard, workouts:Dumbbell, goals:Target, matchups:Users };
export type Tab = keyof typeof tabs;
export type Account = { days:Day[]; source:Source; tab:Tab; invite?:string; autoplay?:boolean };
const icons = [Footprints,Timer,Route,Dumbbell,Flame,Activity,Medal,Sparkles];

export default function Dashboard({ account, locale, change }: {account:Account; locale:string; change:(tab:Tab)=>void}) {
  const {days, source, invite} = account;
  const t = copy(locale);
  const [tab,setTab] = useState(account.tab);
  const [unit,setUnit] = useState<Unit>("year");
  const [anchor,setAnchor] = useState(days.at(-1)?.date ?? "");
  const [playing,setPlaying] = useState(!!account.autoplay);
  const ranges = useMemo(() => periods(days, unit, locale, t),[days,unit,locale,t]);
  const i = Math.max(0,ranges.findIndex(r => anchor >= r.from && anchor <= r.to));
  const period = ranges[i];
  const selected = useMemo(() => days.filter(d => d.date >= period.from && d.date <= period.to),[days,period]);
  const data = useMemo(() => summarize(selected,period),[selected,period]);
  const result = useMemo(() => data && highlights(data,period.label,locale,t),[data,period,locale,t]);
  const chart = data ? buckets(data,unit,locale) : [];
  const max = Math.max(...chart.map(x => x.steps),1);
  const fmt = (n:number) => n.toLocaleString(locale);
  const sourceName = source === "Demo" ? t.sample : source === "Local" ? t.data : source;

  return <main className="dash shell">
    <div className="dash-nav">
      <nav>{(Object.keys(tabs) as Tab[]).map(name => {
        const Icon = tabs[name];
        return <button key={name} aria-pressed={tab === name} onClick={() => {
          if (!days.length && (name === "overview" || name === "workouts")) change(name);
          else setTab(name);
        }}><Icon size={18}/>{t[name]}</button>;
      })}</nav>
      <button className="source-tag" onClick={() => change(tab)}>{sourceName}<ChevronDown size={15}/></button>
    </div>
    {tab === "goals" ? <Goals locale={locale} days={days} source={source}/> :
      tab === "matchups" ? <Matchups days={days} source={source} locale={locale} invite={invite}/> :
      <>
        <div className="dash-title">
          <h1>{tab === "workouts" ? t.workouts : t.summary}</h1>
          <div className="period-switch">
            {(["week","month","year","all"] as const).map(key =>
              <button key={key} aria-pressed={unit === key} onClick={() => setUnit(key)}>{t[key]}</button>)}
          </div>
        </div>
        <div className="period">
          {unit !== "all" && <button aria-label={t.previous} disabled={i+1 === ranges.length} onClick={() => setAnchor(ranges[i+1].from)}><ChevronLeft size={19}/></button>}
          <label className="picker"><CalendarDays size={17}/>{period.label}
            {unit !== "all" && <><ChevronDown size={16}/><select aria-label={t.range} value={period.from} onChange={e => setAnchor(e.target.value)}>
              {ranges.map(r => <option key={r.from} value={r.from}>{r.label}</option>)}
            </select></>}
          </label>
          {unit !== "all" && <button aria-label={t.next} disabled={!i} onClick={() => setAnchor(ranges[i-1].from)}><ChevronRight size={19}/></button>}
        </div>
        {tab === "workouts" ? <Workouts locale={locale} days={selected} period={period.label}/> :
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
              <div className="mini-rings"><Trophy size={46}/></div>
              <span>{sourceName} · {period.label}</span>
              <h2>Fit Wrapped</h2>
              <p>{t.tracked}: {fmt(data.days.length)}</p>
              <button onClick={() => setPlaying(true)} className="action"><Play fill="currentColor"/>{t.play}</button>
            </section>
            {!!chart.length && <section className="trend">
              <h2>{t.trend}</h2>
              <div className="chart">
                {chart.map(({steps,label},idx) =>
                  <div key={idx} tabIndex={0} aria-label={`${label}: ${fmt(steps)}`}>
                    <span>{label}: {fmt(steps)}</span>
                    <i style={{height:`${100*steps/max}%`}}/>
                    <small>{idx%Math.ceil(chart.length/10) === 0 ? label : ""}</small>
                  </div>)}
              </div>
            </section>}
            {playing && <Story cards={result.cards} close={() => setPlaying(false)} t={t}/>}
          </div>}
      </>}
  </main>;
}
