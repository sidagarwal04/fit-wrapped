"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight, Check, ChevronLeft, ChevronRight, Copy, Flame, Footprints, LockKeyhole,
  LogOut, Plus, RefreshCw, Repeat2, Route, Timer, Trash2, Trophy, Users,
} from "lucide-react";
import type { Day, Source } from "../lib/recap";
import {
  aggregate, capacity, currentIndex, metrics, preset, round, standings, validDate,
  type Dashboard, type Match, type Metric, type Period, type Repeat,
} from "../lib/matchups";
import { matchupLabels, stepCount, type Labels } from "./matchups-copy";
import { copy as appCopy } from "../lib/copy";
import Story from "./Story";
import s from "./matchups.module.css";

type Props = { days: Day[]; source: Source; invite?: string; locale: string };
type Controls = {
  locale: string; t: Labels; today: string; busy: boolean; error: string;
  submit: (body: Record<string, unknown>) => void;
};
const icons = { steps: Footprints, distance: Route, minutes: Timer, streak: Flame };

function dates({ start, end }: Period, locale: string) {
  return new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })
    .formatRange(new Date(start), new Date(end));
}

function score(total: number, metric: Metric, locale: string) {
  if (metric === "steps") return stepCount(total, locale);
  const value = metric === "distance" ? total / 1000 : total;
  const units = { distance: "kilometer", minutes: "minute", streak: "day" };
  return value.toLocaleString(locale, {
    style: "unit", unit: units[metric], unitDisplay: metric === "streak" ? "long" : "short", maximumFractionDigits: 3,
  });
}

function Alias({ t }: { t: Labels }) {
  return <label className={s.field}>{t.alias}
    <input required name="alias" autoComplete="off" maxLength={24} placeholder={t.nickname} />
  </label>;
}

function Create({ today, locale, busy, submit, error, t }: Controls) {
  const [metric, setMetric] = useState<Metric>("steps");
  const [range, setRange] = useState("week");
  const [repeat, setRepeat] = useState<Repeat>("once");
  const [custom, setCustom] = useState(() => preset(today, "week"));
  const period = range === "week" || range === "month" ? preset(today, range) : custom;
  const first = validDate(period.start) ? round({ ...period, repeat }, 0) : period;
  const valid = validDate(first.start) && validDate(first.end) && first.end >= first.start;
  const week = preset(today, "week");
  const weekday = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" });

  return <form className={`${s.card} ${s.stack}`} onSubmit={event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    submit({ action: "create", name: data.get("name"), alias: data.get("alias"), metric, repeat, ...first });
  }}>
    <h2>{t.newMatch}</h2>
    <div className={s.fields}>
      <label className={s.field}>{t.name}
        <input required name="name" maxLength={48} placeholder={t.example} />
      </label>
      <Alias t={t} />
    </div>
    <fieldset className={s.field}>
      <legend>{t.metric}</legend>
      <div className={s.metrics}>
        {(Object.keys(metrics) as Metric[]).map(key => {
          const Icon = icons[key];
          return <button type="button" key={key} aria-pressed={metric === key} onClick={() => setMetric(key)}>
            <Icon size={23} />{t[key]}
          </button>;
        })}
      </div>
      <span className={s.hint}>{metric === "streak" ? t.longest : t.highest}</span>
    </fieldset>
    <div className={s.fields}>
      <label className={s.field}>{t.firstRound}
        <select value={range} onChange={e => {
          setRange(e.target.value);
          setRepeat("once");
        }}>
          <option value="week">{t.week} · {weekday.format(new Date(week.start))}–{weekday.format(new Date(week.end))}</option>
          <option value="month">{t.month}</option>
          <option value="custom">{t.custom}</option>
        </select>
      </label>
      <label className={s.field}>{t.repeat}
        <select value={repeat} onChange={e => setRepeat(e.target.value as Repeat)}>
          <option value="once">{t.once}</option>
          {range !== "month" && <option value="weekly">{t.weekly}</option>}
          {range !== "week" && <option value="monthly">{t.monthly}</option>}
        </select>
      </label>
    </div>
    {range === "custom" && <div className={s.fields}>
      <label className={s.field}>{t.start}
        <input required type="date" value={custom.start} onChange={e => setCustom({ ...custom, start: e.target.value })} />
      </label>
      <label className={s.field}>{t.end} {repeat !== "once" && `· ${t.auto}`}
        <input required type="date" disabled={repeat !== "once"} min={custom.start > today ? custom.start : today}
          value={first.end} onChange={e => setCustom({ ...custom, end: e.target.value })} />
      </label>
    </div>}
    <p className={s.hint}>{valid ? `${dates(first, locale)} · ${t.inclusive}, UTC` : t.dates}
      {repeat !== "once" && ` · ${t.reset}`}</p>
    <p className={s.hint}>{t.sharing}</p>
    {error && <p role="alert" className={s.error}>{error}</p>}
    <button className={s.primary} disabled={busy || !valid}>{t.create} <ArrowRight size={18} /></button>
  </form>;
}

function Join({ invitation, today, locale, submit, busy, error, t }: Controls & { invitation: NonNullable<Dashboard["invitation"]> }) {
  const period = round(invitation, currentIndex(invitation, today));
  const reason = period.end < today ? t.finished : invitation.count >= capacity ? t.full : "";
  return <form className={`${s.card} ${s.stack}`} onSubmit={event => {
    event.preventDefault();
    submit({ action: "join", id: invitation.id, alias: new FormData(event.currentTarget).get("alias") });
  }}>
    <div className={s.eyebrow}><Users size={17} />{t.invite}</div>
    <div>
      <h2>{invitation.name}</h2>
      <p>{t[invitation.metric]} · {t[invitation.repeat]} · {t.members}: {invitation.count.toLocaleString(locale)}/{capacity.toLocaleString(locale)}</p>
      <p>{dates(period, locale)} · UTC</p>
    </div>
    {reason ? <p>{reason}</p> : <>
      <Alias t={t} />
      <p className={s.hint}>{t.sharing}</p>
      {error && <p role="alert" className={s.error}>{error}</p>}
      <button className={s.primary} disabled={busy}>{t.join} <ArrowRight size={18} /></button>
    </>}
  </form>;
}

function Invite({ id, t }: { id: string; t: Labels }) {
  const [result, setResult] = useState("");
  const url = `${location.origin}/?invite=${id}`;
  return <div className={s.invite}>
    <input aria-label={t.link} value={url} readOnly onFocus={e => e.target.select()} />
    <button className={s.secondary} onClick={async () => {
      try {
        await navigator.clipboard.writeText(url);
        setResult("copied");
        setTimeout(() => setResult(""), 2500);
      } catch { setResult("manual"); }
    }}>{result === "copied" ? <><Check size={16} />{t.copied}</> : <><Copy size={16} />{t.copy}</>}</button>
    {result === "manual" && <span className={s.hint} role="status">{t.manual}</span>}
  </div>;
}

function Board({ match, today, source, days, locale, busy, submit, error, t }: Props & Controls & { match: Match }) {
  const [history, setHistory] = useState<number | null>(null);
  const [recapping, setRecapping] = useState(false);
  const latest = currentIndex(match, today);
  const index = history ?? latest;
  const period = round(match, index);
  const done = period.end < today;
  const upcoming = period.start > today;
  const ranked = standings(match.players, period.start);
  const winners = ranked.filter(p => p.rank === 1).map(p => p.alias);
  const format = (value: number) => score(value, match.metric, locale);
  const preview = aggregate(days, source, match.metric, period, today);
  const shared = ranked.find(p => p.alias === match.me)?.total;
  const canInvite = match.players.length < capacity && !done;
  const remove = () => {
    if (window.confirm(match.host ? t.confirmRemove : t.confirmLeave)) {
      submit({ action: match.host ? "delete" : "leave", id: match.id });
    }
  };
  return <div className={`${s.card} ${s.stack}`}>
    <div className={s.row}>
      <div>
        <h2>{match.name}</h2>
        <p className={s.meta}><Users size={16} />{t.members}: {match.players.length.toLocaleString(locale)}/{capacity.toLocaleString(locale)} · {t[match.metric]}
          {match.repeat !== "once" && <><Repeat2 size={15} />{t[match.repeat]}</>}</p>
      </div>
      <span className={s.badge}>{done ? t.finished : upcoming ? t.upcoming : t.live}</span>
    </div>
    {canInvite && <div>
      <Invite id={match.id} t={t} />
      <p className={s.hint}>{t.private}</p>
    </div>}
    <div className={s.row}>
      <div>
        <h3>{done ? t.recap : t.board}{match.repeat !== "once" && ` · ${t.round} ${(index + 1).toLocaleString(locale)}`}</h3>
        <p className={s.hint}>{dates(period, locale)} · UTC</p>
      </div>
      {latest > 0 && <div className={s.nav}>
        <button className={s.secondary} aria-label={t.prev} disabled={index === 0} onClick={() => setHistory(index - 1)}><ChevronLeft size={18} /></button>
        <button className={s.secondary} aria-label={t.next} disabled={index === latest}
          onClick={() => setHistory(index + 1 === latest ? null : index + 1)}><ChevronRight size={18} /></button>
      </div>}
    </div>
    {done && <div className={s.recap}><Trophy size={24} />
      {winners.length ? `${winners.length > 1 ? t.tie : t.first}: ${new Intl.ListFormat(locale).format(winners)} · ${format(ranked[0].total!)}` : t.empty}
    </div>}
    {done && winners.length > 0 && <>
      <button className={s.secondary} onClick={() => setRecapping(true)}>{appCopy(locale).resume} · {t.recap}<ArrowRight size={17}/></button>
      {recapping && <Story close={() => setRecapping(false)} t={appCopy(locale)} cards={[
        {scene:{kind:"matchup"},eyebrow:t.recap,title:match.name,subtitle:dates(period,locale),
          stats:[{label:t.members,value:String(match.players.length)}]},
        {scene:{kind:"matchup"},eyebrow:t[match.metric],title:format(ranked[0].total!),subtitle:winners.length>1 ? t.tie : t.first,stats:[]},
        {scene:{kind:"matchup"},eyebrow:match.name,title:new Intl.ListFormat(locale).format(winners),subtitle:t.recap,
          stats:ranked.filter(p => p.total !== null).slice(0,3).map(p => ({label:p.alias,value:format(p.total!)}))},
      ]}/>}
    </>}
    <ol className={s.ranking}>
      {ranked.filter(p => !done || p.total !== null).map(p => <li key={p.alias}>
        <span className={s.rank}>{p.rank === 1 ? <Trophy aria-label={t.first} size={20} /> : p.rank?.toLocaleString(locale) ?? "–"}</span>
        <strong>{p.alias}{p.alias === match.me && <span className={s.you}> · {t.you}</span>}</strong>
        <div className={s.points}>{p.total === null ? <span>{t.missing}</span> : <>
          <strong>{format(p.total)}</strong>
          {p.gap !== null && p.gap > 0 && <span>{t.gap}: {format(p.gap)}</span>}
        </>}</div>
      </li>)}
    </ol>
    {!done && !upcoming && <div className={`${s.row} ${s.sync}`}>
      <div>
        <h3>{t.score}{preview !== null && ` · ${format(preview)}`}</h3>
        <p className={s.hint}>{source === "Demo" ? t.demo : preview === null ? t.noData : shared === preview ? t.current : t.share}</p>
      </div>
      {preview !== null && <button className={s.primary} disabled={busy || shared === preview}
        onClick={() => submit({ action: "sync", id: match.id, round: period.start, total: preview })}>
        {shared === preview ? <><Check size={16} />{t.synced}</> : <><RefreshCw size={16} />{t.sync}</>}
      </button>}
    </div>}
    {error && <p role="alert" className={s.error}>{error}</p>}
    <div className={s.row}>
      <span className={s.hint}>{done ? t.final : t.refresh}</span>
      <button className={s.remove} disabled={busy} onClick={remove}>
        {match.host ? <><Trash2 size={15} />{t.remove}</> : <><LogOut size={15} />{t.leave}</>}
      </button>
    </div>
  </div>;
}

export default function Matchups({ days, source, invite, locale }: Props) {
  const t = matchupLabels(locale);
  const [data, setData] = useState<Dashboard>();
  const [selected, setSelected] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [offline, setOffline] = useState("");
  const version = useRef(0);
  const pending = useRef(false);
  const load = useCallback(async (body?: Record<string, unknown>) => {
    if (pending.current) return;
    const request = ++version.current;
    if (body) {
      pending.current = true;
      setBusy(true);
      setError("");
    }
    try {
      const res = await fetch("/api/matchups", {
        method: "POST", headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({ action: "read", invite, ...body }),
      });
      const result = await res.json();
      if (version.current !== request) return;
      if (!res.ok) {
        (body ? setError : setOffline)(result.error || "offline");
        return;
      }
      setOffline("");
      setData(result);
      if (body) setSelected(result.focus ?? result.matches[0]?.id ?? "new");
    } catch {
      if (version.current === request) setOffline("offline");
    } finally {
      if (body) {
        pending.current = false;
        setBusy(false);
      }
    }
  }, [invite]);
  useEffect(() => {
    setSelected(undefined);
    void load();
    const refresh = () => { if (!document.hidden) void load(); };
    const timer = setInterval(refresh, 20000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load]);

  const activeId = selected ?? invite;
  const invitation = activeId === data?.invitation?.id ? data?.invitation : undefined;
  const active = activeId === "new" || invitation ? undefined
    : data?.matches.find(m => m.id === activeId) ?? data?.matches[0];
  const choose = (id: string) => { setSelected(id); setError(""); };
  const controls = { locale, t, busy, submit: load, error: error === "offline" ? t.offline : error, today: data?.today ?? "" };

  return <section className={s.root} lang={locale}>
    <div className={s.row}>
      <div>
        <h1>{t.title}</h1>
        <p>{t.subtitle}</p>
      </div>
      {(active || invitation) && <button className={s.primary} disabled={busy} onClick={() => choose("new")}>
        <Plus size={18} />{t.newMatch}
      </button>}
    </div>
    {offline && <p role="alert" className={s.error}>{offline === "offline" ? t.offline : offline} <button onClick={() => void load()}>{t.retry}</button></p>}
    {source === "Demo" && !active && <p className={s.hint}>{t.demo}</p>}
    {!data && !offline && <p role="status">{t.loading}</p>}
    {data?.invalidInvite && selected === undefined && <p role="alert" className={s.error}>{t.invalid}</p>}
    {data && <div className={s.layout}>
      <div className={`${s.card} ${s.sidebar}`}>
        {data.matches.length || data.invitation ? <>
          <h3>{t.mine}</h3>
          <div className={s.list}>
            {[...(data.invitation ? [data.invitation] : []), ...data.matches].map(m => {
              const Icon = icons[m.metric];
              const period = round(m, currentIndex(m, data.today));
              return <button key={m.id} disabled={busy} aria-pressed={(invitation || active)?.id === m.id} onClick={() => choose(m.id)}>
                <Icon size={20} />
                <span>{m.name}<small>{m === data.invitation ? t.invite : period.end < data.today ? t.finished : period.start > data.today ? t.upcoming : t.live} · {t[m.metric]}</small></span>
              </button>;
            })}
          </div>
        </> : <div className={s.intro}>
          <Trophy size={28} />
          <h2>{t.intro}</h2>
          <p>{t.how}</p>
          <p>{t.open}</p>
        </div>}
      </div>
      {invitation ? <Join key={invitation.id} invitation={invitation} {...controls} />
        : active ? <Board key={active.id} match={active} days={days} source={source} {...controls} />
        : <Create {...controls} />}
    </div>}
    <div className={s.privacy}>
      <LockKeyhole size={17} />
      <p>{t.privacy}</p>
    </div>
  </section>;
}
