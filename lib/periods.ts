import { DAY, iso, weekdayIndex, weekdayName, weekStart, type Day, type Recap } from "./recap";
import { type Copy } from "./copy";
import type { StoryCard } from "./artwork";
import type { Scene } from "./story-scenes";

export type Unit = "week" | "month" | "year" | "all";
export function dateText(date: string, locale: string, options: Intl.DateTimeFormatOptions) {
  return new Date(date).toLocaleDateString(locale, { ...options, timeZone: "UTC" });
}

export function periods(days: Day[], unit: Unit, locale: string, t: Copy) {
  if (!days.length) return [];
  if (unit === "all") return [{ from:days[0].date, to:days.at(-1)!.date, label:t.all }];
  const ranges = new Map<string, {from:string; to:string; label:string}>();
  for (const {date} of days) {
    const d = new Date(date);
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth();
    const from = unit === "week" ? iso(weekStart(d))
      : unit === "month" ? `${date.slice(0,7)}-01` : `${y}-01-01`;
    if (ranges.has(from)) continue;
    const to = unit === "week" ? iso(Date.parse(from) + 6 * DAY)
      : unit === "month" ? iso(Date.UTC(y,m + 1,0)) : `${y}-12-31`;
    const label = unit === "week"
      ? new Intl.DateTimeFormat(locale, { month:"short", day:"numeric", year:"numeric", timeZone:"UTC" })
          .formatRange(new Date(from), new Date(to))
      : unit === "month" ? dateText(from,locale,{month:"long",year:"numeric"}) : String(y);
    ranges.set(from, { from, to, label });
  }
  return [...ranges.values()].reverse();
}

export function buckets(data: Recap, unit: Unit, locale: string) {
  const groups = new Map<string, number>();
  const mode = unit === "all" ? 4 : unit === "year" ? 7 : 10;
  for (const day of data.days) {
    if (day.missingSteps) continue;
    const key = day.date.slice(0,mode);
    groups.set(key, (groups.get(key) ?? 0) + day.steps);
  }
  if (unit === "week" && groups.size) {
    // Keep missing days in their calendar slots without reporting zero steps.
    const monday = weekStart(new Date(data.days[0].date));
    return Array.from({ length: 7 }, (_, i) => ({
      label: weekdayName(i, locale, "short"),
      steps: groups.get(iso(monday + i * DAY)),
    }));
  }
  return [...groups].map(([key,steps]) => ({
    label: mode === 4 ? key : dateText(mode === 7 ? key + "-01" : key, locale,
      mode === 7 ? { month:"short" } : {day:"numeric"}),
    steps,
  }));
}

export function highlights(d: Recap, title: string, locale: string, t: Copy) {
  const n = (v: number, digits = 0) => v.toLocaleString(locale, { maximumFractionDigits:digits });
  const activity = { Running:t.running, Walking:t.walking, Cycling:t.cycling, Swimming:t.swimming, Strength:t.strength };
  const styles: Record<string,string> = {
    "Streak Machine":t.style1,"Weekend Warrior":t.style2,"Distance Hero":t.style3,
    "Burst Runner":t.style4,"Steady Strider":t.style5,
  };
  const top = d.top ? activity[d.top[0] as keyof typeof activity] ?? d.top[0] : undefined;
  const metrics = [
    {label:t.steps, value:d.tracked ? n(d.total) : undefined},
    {label:t.active, value:d.minutes == null ? undefined : `${n(d.minutes)} min`},
    {label:t.distance, value:d.distanceDays ? `${n(d.km,2)} km` : undefined},
    {label:t.workouts, value:d.workouts.length ? n(d.workouts.length) : undefined},
    {label:t.streak, value:d.tracked ? new Intl.NumberFormat(locale, {style:"unit",unit:"day",unitDisplay:"long"}).format(d.longest) : undefined},
    {label:t.energy, value:d.kcal == null ? undefined : `${n(d.kcal)} kcal`},
    {label:t.top, value:top},
    {label:t.daily, value:d.tracked ? n(d.average) : undefined},
  ];
  const stats = metrics.flatMap(m => m.value != null ? [{label:m.label,value:m.value}] : []);
  const cards: StoryCard[] = [];
  const add = (kind: "steps" | "distance" | "workouts" | "time" | "energy", index: number, extras: number[]) => {
    const m = metrics[index];
    if (m.value) cards.push({scene:{kind},eyebrow:title,title:m.value,subtitle:m.label,
      stats:extras.flatMap(i => metrics[i].value ? [{label:metrics[i].label,value:metrics[i].value!}] : [])});
  };
  add("steps",0,[7,2]);
  add("distance",2,[1,5]);
  if (d.total > 0) {
    cards.push({scene:{kind:"best"},eyebrow:t.best, title:dateText(d.best.date,locale,{month:"long",day:"numeric",year:"numeric"}),
      subtitle:`${n(d.best.steps)} ${t.steps}`,stats:[]});
    if (d.peakMonth && d.days[0].date.slice(0,7) !== d.days.at(-1)!.date.slice(0,7)) {
      const {key, steps} = d.peakMonth;
      const first = new Date(`${key}-01`);
      const offset = weekdayIndex(first);
      const length = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth()+1, 0)).getUTCDate();
      const daily = Array<number | null>(length).fill(null);
      for (const day of d.days) {
        if (day.date.startsWith(key) && !day.missingSteps) daily[Number(day.date.slice(-2))-1] = day.steps;
      }
      const scene: Scene = {kind:"month",offset,daily};
      cards.push({scene,eyebrow:t.bestMonth,title:dateText(key+"-01",locale,{month:"long",year:"numeric"}),
        subtitle:`${n(steps)} ${t.steps}`,stats:[]});
    }
    if (d.tracked >= 7) {
      const scene: Scene = {kind:"weekday",means:d.means,top:d.topDay,labels:d.means.map((_,i)=>weekdayName(i,locale,"narrow"))};
      cards.push({scene,eyebrow:t.topDayAverage,title:weekdayName(d.topDay,locale,"long"),subtitle:`${n(d.means[d.topDay])} ${t.steps}`,
        stats:[{label:`${t.daily} · ${title}`,value:`${n(d.average)} ${t.steps}`}]});
    }
    cards.push({scene:{kind:"streak"},eyebrow:title,title:metrics[4].value!,subtitle:t.streak,
      stats:[{label:t.day10,value:n(d.tenKDays)}]});
  }
  add("workouts",3,[6,1]);
  add("time",1,[5,2]);
  if (!d.minutes && d.kcal) add("energy",5,[]);
  if (d.total) cards.push({scene:{kind:"style",style:d.personality},eyebrow:t.movement,title:styles[d.personality],subtitle:title,stats:stats.slice(0,3)});
  cards.push({scene:{kind:"summary"},eyebrow:t.finished,title,subtitle:`${t.tracked}: ${n(d.days.length)}`,stats:stats.slice(0,6)});
  return { metrics, cards };
}
