"use client";

import { useMemo, useState } from "react";
import {
  Activity, Bike, BicepsFlexed, ChevronDown, Clock3, Dumbbell, Flame, Footprints,
  Gauge, ListFilter, Route, Search, Timer, Trophy, Waves, Zap,
} from "lucide-react";
import type { Day, Workout } from "../lib/recap";
import { workoutDistanceFormatter, workoutHistory, workoutStats, workoutTrend, type WorkoutMetric } from "../lib/workouts";
import s from "./workouts.module.css";

type Props = { days: Day[]; locale: string; period: string; week?: { from: string; to: string } };
type Entry = ReturnType<typeof workoutHistory>[number];
type Four = [string, string, string, string];
function labels(
  [all, search, feed]: [string, string, string],
  [count, minutes, meters, pace, kcal, steps]: [...Four, string, string],
  [peak, fastest, average, coverage]: Four,
  [empty, none, reset, more]: Four,
  [Running, Walking, Cycling, Strength, Swimming, Yoga, HIIT, Other]: [...Four, ...Four],
) {
  return {
    all, search, feed, count, minutes, meters, pace, kcal, steps, peak, fastest, average,
    coverage, empty, none, reset, more, types: { Running, Walking, Cycling, Strength, Swimming, Yoga, HIIT, Other },
  };
}
const copy: Record<string, ReturnType<typeof labels>> = {
  en: labels(
    ["All activities", "Search by activity or date", "Daily workout history"],
    ["Sessions", "Duration", "Distance", "Pace", "Energy", "Steps"],
    ["Peak", "Fastest pace", "Avg. duration", "Sessions with data"],
    ["No workouts recorded for this period", "No matching workouts", "Clear filters", "Show more"],
    ["Running", "Walking", "Cycling", "Strength", "Swimming", "Yoga", "HIIT", "Other"]),
  es: labels(
    ["Todas las actividades", "Buscar por actividad o fecha", "Entrenamientos por día"],
    ["Sesiones", "Duración", "Distancia", "Ritmo", "Energía", "Pasos"],
    ["Máximo", "Mejor ritmo", "Duración media", "Sesiones con datos"],
    ["No hay entrenamientos registrados en este período", "Sin resultados", "Borrar filtros", "Ver más"],
    ["Carrera", "Caminata", "Ciclismo", "Fuerza", "Natación", "Yoga", "HIIT", "Otro"]),
  fr: labels(
    ["Toutes les activités", "Rechercher une activité ou une date", "Entraînements par jour"],
    ["Séances", "Durée", "Distance", "Allure", "Énergie", "Pas"],
    ["Maximum", "Meilleure allure", "Durée moyenne", "Séances avec données"],
    ["Aucun entraînement enregistré sur cette période", "Aucun résultat", "Effacer les filtres", "Voir plus"],
    ["Course à pied", "Marche", "Vélo", "Musculation", "Natation", "Yoga", "HIIT", "Autre"]),
  ja: labels(
    ["すべての種目", "種目または日付で検索", "日別ワークアウト履歴"],
    ["セッション数", "時間", "距離", "ペース", "消費エネルギー", "歩数"],
    ["最大", "最速ペース", "平均時間", "データのあるセッション"],
    ["この期間に記録されたワークアウトはありません", "条件に合うワークアウトはありません", "絞り込みを解除", "もっと見る"],
    ["ランニング", "ウォーキング", "サイクリング", "筋力トレーニング", "水泳", "ヨガ", "HIIT", "その他"]),
  de: labels(
    ["Alle Aktivitäten", "Nach Aktivität oder Datum suchen", "Trainings nach Tag"],
    ["Einheiten", "Dauer", "Distanz", "Tempo", "Energie", "Schritte"],
    ["Höchstwert", "Bestes Tempo", "Ø Dauer", "Einheiten mit Daten"],
    ["Keine Trainings in diesem Zeitraum aufgezeichnet", "Keine passenden Trainings", "Filter löschen", "Mehr anzeigen"],
    ["Laufen", "Gehen", "Radfahren", "Krafttraining", "Schwimmen", "Yoga", "HIIT", "Sonstige"]),
  nl: labels(
    ["Alle activiteiten", "Zoek op activiteit of datum", "Trainingen per dag"],
    ["Sessies", "Duur", "Afstand", "Tempo", "Energie", "Stappen"],
    ["Hoogste waarde", "Snelste tempo", "Gemiddelde duur", "Sessies met gegevens"],
    ["Geen trainingen vastgelegd in deze periode", "Geen trainingen gevonden", "Filters wissen", "Meer tonen"],
    ["Hardlopen", "Wandelen", "Fietsen", "Krachttraining", "Zwemmen", "Yoga", "HIIT", "Overig"]),
  cs: labels(
    ["Všechny aktivity", "Hledat podle aktivity nebo data", "Tréninky podle dnů"],
    ["Tréninky", "Délka", "Vzdálenost", "Tempo", "Energie", "Kroky"],
    ["Maximum", "Nejrychlejší tempo", "Průměrná délka", "Tréninky s údaji"],
    ["V tomto období nebyly zaznamenány žádné tréninky", "Žádné odpovídající tréninky", "Zrušit filtry", "Zobrazit více"],
    ["Běh", "Chůze", "Cyklistika", "Silový trénink", "Plavání", "Jóga", "HIIT", "Ostatní"]),
  it: labels(
    ["Tutte le attività", "Cerca per attività o data", "Allenamenti per giorno"],
    ["Sessioni", "Durata", "Distanza", "Passo", "Energia", "Passi"],
    ["Massimo", "Passo migliore", "Durata media", "Sessioni con dati"],
    ["Nessun allenamento registrato in questo periodo", "Nessun risultato", "Rimuovi filtri", "Mostra altro"],
    ["Corsa", "Camminata", "Ciclismo", "Forza", "Nuoto", "Yoga", "HIIT", "Altro"]),
  ko: labels(
    ["모든 활동", "활동 또는 날짜로 검색", "날짜별 운동 기록"],
    ["운동 횟수", "운동 시간", "거리", "페이스", "에너지", "걸음 수"],
    ["최고 기록", "가장 빠른 페이스", "평균 운동 시간", "데이터가 있는 운동"],
    ["이 기간에 기록된 운동이 없습니다", "검색 결과가 없습니다", "필터 초기화", "더 보기"],
    ["달리기", "걷기", "사이클링", "근력 운동", "수영", "요가", "HIIT", "기타"]),
  pt: labels(
    ["Todas as atividades", "Buscar por atividade ou data", "Treinos por dia"],
    ["Sessões", "Duração", "Distância", "Ritmo", "Energia", "Passos"],
    ["Máximo", "Melhor ritmo", "Duração média", "Sessões com dados"],
    ["Nenhum treino registrado neste período", "Nenhum treino encontrado", "Limpar filtros", "Ver mais"],
    ["Corrida", "Caminhada", "Ciclismo", "Força", "Natação", "Ioga", "HIIT", "Outro"]),
  ru: labels(
    ["Все занятия", "Поиск по занятию или дате", "Тренировки по дням"],
    ["Тренировки", "Длительность", "Расстояние", "Темп", "Энергия", "Шаги"],
    ["Максимум", "Лучший темп", "Средняя длительность", "Тренировки с данными"],
    ["За этот период нет записанных тренировок", "Тренировки не найдены", "Сбросить фильтры", "Показать ещё"],
    ["Бег", "Ходьба", "Велоспорт", "Силовая тренировка", "Плавание", "Йога", "ВИИТ", "Другое"]),
};

const metrics = ["count", "minutes", "meters", "pace", "kcal"] as const;
const icons = { count: Dumbbell, minutes: Clock3, meters: Route, pace: Gauge, kcal: Flame };
const activities = new Map(Object.entries({
  Running: Activity, Walking: Footprints, Cycling: Bike, Strength: BicepsFlexed, Swimming: Waves, HIIT: Zap,
}));
const pageSize = 15;

function presentation(locale: string) {
  const text = copy[locale] ?? copy.en;
  const names = new Map(Object.entries(text.types));
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format;
  const unit = (unit: string, maximumFractionDigits = 0) =>
    new Intl.NumberFormat(locale, { style: "unit", unit, maximumFractionDigits }).format;
  const hour = unit("hour"), minute = unit("minute"), second = unit("second", 1);
  const distance = workoutDistanceFormatter(locale);
  const date = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format;
  const full = date({ dateStyle: "full" }), short = date({ dateStyle: "medium" });
  const time = date({ timeStyle: "short" });
  const duration = (minutes: number) => {
    if (minutes < 1) return second(minutes * 60);
    const total = Math.round(minutes);
    if (total < 60) return minute(total);
    return [hour(Math.floor(total / 60)), total % 60 ? minute(total % 60) : ""].join(" ").trim();
  };
  function format(metric: WorkoutMetric, value: number) {
    switch (metric) {
      case "count":
      case "steps": return number(value);
      case "minutes": return duration(value);
      case "meters": return distance(value);
      case "kcal": return `${number(value)} ${locale === "ru" ? "ккал" : "kcal"}`;
      case "pace": {
        const seconds = Math.round(value);
        return `${number(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, "0")} /${locale === "ru" ? "км" : "km"}`;
      }
    }
  }
  function when(w: Pick<Workout, "date" | "time">, long = false) {
    const day = (long ? full : short)(Date.parse(w.date));
    const stamp = w.time && Date.parse(`${w.date}T${w.time}Z`);
    return typeof stamp === "number" && Number.isFinite(stamp) ? `${day} · ${time(stamp)}` : day;
  }
  function coverage(samples: number, count: number) {
    return samples < count ? `${text.coverage}: ${number(samples)}/${number(count)}` : undefined;
  }
  return { text, format, number, when, date, coverage, name: (type: string) => names.get(type) ?? type };
}
type Presentation = ReturnType<typeof presentation>;

function Chart({ points, metric, ui }: {
  points: ReturnType<typeof workoutTrend>; metric: WorkoutMetric; ui: Presentation;
}) {
  const [selected, select] = useState<string>();
  const { format, text } = ui;
  const { unit } = points[0];
  const tick = ui.date(unit === "day" ? { day: "numeric", month: "short" }
    : unit === "month" ? { month: "short", year: "2-digit" } : { year: "numeric" });
  const bars = points.map(({ date, stats }) => {
    const value = stats?.[metric].value;
    const coverage = stats && ui.coverage(stats[metric].samples, stats.count.value);
    return { date, label: tick(Date.parse(date)), value, coverage };
  });
  const measured = bars.flatMap(bar => bar.value == null ? [] : [{ ...bar, value: bar.value }]);
  if (!measured.length) return null;
  const max = Math.max(...measured.map(bar => bar.value));
  const peak = measured.reduce((a, b) => {
    const better = metric === "pace" ? b.value < a.value : b.value > a.value;
    return better ? b : a;
  });
  const current = measured.find(bar => bar.date === selected) ?? peak;
  const last = bars.length - 1;

  return <div className={s.chart} role="group" aria-label={text[metric]}>
    <div className={s.readout}>
      {current === peak && <><Trophy size={17} /> {metric === "pace" ? text.fastest : text.peak} · </>}
      {current.label} <strong>{format(metric, current.value)}</strong>
      {current.coverage && <small>({current.coverage})</small>}
    </div>
    <div className={s.plot}>
      <div className={s.scale}><span>{format(metric, max)}</span><span>{ui.number(0)}</span></div>
      <div className={s.bars} onMouseLeave={() => select(undefined)}>
        {bars.map(({ date, label, value, coverage }, i) => {
          const edge = i === 0 || i === last;
          const middle = i === Math.round(last / 2);
          const show = edge || middle || i === Math.round(last / 4) || i === Math.round(last * 3 / 4);
          return <div className={s.slot} key={date}>
            {value != null && <button type="button" aria-label={`${label}: ${format(metric, value)}${coverage ? ` (${coverage})` : ""}`}
              data-active={current.date === date} onClick={() => select(date)} onMouseEnter={() => select(date)}
              onFocus={() => select(date)} onBlur={() => select(undefined)}>
              <span style={{ height: `${max ? value / max * 100 : 0}%` }} />
            </button>}
            {show && <span className={edge ? s.edge : middle ? s.middle : s.tick}>{label}</span>}
          </div>;
        })}
      </div>
    </div>
  </div>;
}

function Overview({ days, week, workouts, ui }: Pick<Props, "days" | "week"> & { workouts: Workout[]; ui: Presentation }) {
  const [chosen, choose] = useState<(typeof metrics)[number]>("minutes");
  const stats = useMemo(() => workoutStats(workouts), [workouts]);
  const points = useMemo(() => workoutTrend(days, workouts, week), [days, workouts, week]);
  const { text, format } = ui;
  const singleType = workouts.every(w => w.type === workouts[0].type);
  const available = metrics.filter(m => stats[m].value != null && (m !== "pace" || singleType));
  const metric = available.includes(chosen) ? chosen : "minutes";
  const count = workouts.length;

  return <section className={s.card}>
    <div className={s.metrics}>
      {available.map(m => {
        const Icon = icons[m];
        const { value, samples } = stats[m];
        return <button key={m} type="button" aria-pressed={metric === m} onClick={() => choose(m)}>
          <span><Icon size={18} data-tone={m} />{text[m]}</span>
          <strong>{format(m, value!)}</strong>
          {samples < count && <small>{ui.coverage(samples, count)}</small>}
        </button>;
      })}
    </div>
    <Chart key={metric} points={points} metric={metric} ui={ui} />
    <p className={s.average}><Timer size={16} /> {text.average}: <strong>{format("minutes", stats.minutes.value / count)}</strong></p>
  </section>;
}

function DailyEntry({ entry, ui }: { entry: Entry; ui: Presentation }) {
  const { text, format, name, when, number } = ui;
  const Icon = activities.get(entry.type) ?? Activity;
  const stats = workoutStats(entry.workouts);
  const count = stats.count.value;
  const fields = (["minutes", "meters", "pace", "kcal", "steps"] as const).flatMap(metric => {
    const { value, samples } = stats[metric];
    if (value == null) return [];
    return [{ metric, value: format(metric, value), samples, coverage: ui.coverage(samples, count) }];
  });
  return <details className={s.session}>
    <summary>
      <span className={s.badge} data-activity={entry.type}><Icon size={22} /></span>
      <span className={s.identity}>
        <strong>{name(entry.type)}</strong>
        <span><time dateTime={entry.date}>{when(entry)}</time>{count > 1 && ` · ${text.count}: ${number(count)}`}</span>
      </span>
      <span className={s.summary}>
        {fields.map(({ metric, value, samples, coverage }) => {
          if (metric === "steps" || metric === "pace") return null;
          const MetricIcon = icons[metric];
          return <span key={metric} title={coverage}>
            <MetricIcon size={16} />{value}
            {coverage && <small>({number(samples)}/{number(count)})</small>}
          </span>;
        })}
      </span>
      <ChevronDown size={19} className={s.arrow} />
    </summary>
    <div className={s.details}>
      <p>{when(entry, true)}</p>
      <dl>{fields.map(({ metric, value, coverage }) => <div key={metric}>
        <dt>{text[metric]}</dt>
        <dd>{value}{coverage && <small>{coverage}</small>}</dd>
      </div>)}</dl>
    </div>
  </details>;
}

function Feed({ days, locale, period, week }: Props) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [limit, setLimit] = useState(pageSize);
  const ui = useMemo(() => presentation(locale), [locale]);
  const { text, number } = ui;
  const all = useMemo(() => workoutHistory(days), [days]);
  const types = useMemo(() => [...new Set(all.map(w => w.type))]
    .sort((a, b) => ui.name(a).localeCompare(ui.name(b), locale)), [all, locale, ui]);
  const filtered = useMemo(() => {
    const term = query.trim().toLocaleLowerCase(locale);
    return all.filter(entry => (!type || entry.type === type) && (!term || entry.workouts.some(w =>
      `${w.type} ${ui.name(w.type)} ${w.date} ${ui.when(w)} ${ui.when(w, true)}`.toLocaleLowerCase(locale).includes(term))));
  }, [all, locale, query, type, ui]);
  const workouts = useMemo(() => filtered.flatMap(entry => entry.workouts), [filtered]);

  if (!all.length) return <div className={s.empty}>
    <Dumbbell size={32} /><strong>{text.empty}</strong>{period}
  </div>;

  return <>
    <div className={s.filters}>
      <label><Search size={19} /><input type="search" aria-label={text.search} placeholder={text.search}
        value={query} onChange={e => { setQuery(e.target.value); setLimit(pageSize); }} /></label>
      <label><ListFilter size={19} /><select aria-label={text.all} value={type}
        onChange={e => { setType(e.target.value); setLimit(pageSize); }}>
        <option value="">{text.all}</option>
        {types.map(t => <option key={t} value={t}>{ui.name(t)}</option>)}
      </select></label>
    </div>
    {!filtered.length ? <div className={s.empty} role="status">
      <Search size={28} /><strong>{text.none}</strong>
      <button type="button" onClick={() => { setQuery(""); setType(""); }}>{text.reset}</button>
    </div> : <>
      <Overview days={days} week={week} workouts={workouts} ui={ui} />
      <section className={s.card}>
        <h2 aria-live="polite">{text.feed} <span>{number(filtered.length)}</span></h2>
        {filtered.slice(0, limit).map(entry =>
          <DailyEntry key={entry.key} entry={entry} ui={ui} />)}
        {limit < filtered.length && <button type="button" className={s.more} onClick={() => setLimit(limit + pageSize)}>
          {text.more}<ChevronDown size={17} />
        </button>}
      </section>
    </>}
  </>;
}

export default function Workouts(props: Props) {
  return <div className={s.page} lang={props.locale}><Feed key={props.period} {...props} /></div>;
}
