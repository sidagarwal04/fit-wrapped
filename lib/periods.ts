import { DAY, iso, type Day, type Recap } from "./recap";
import { type Copy } from "./copy";
import type { ArtCard } from "./artwork";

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
    const from = unit === "week" ? iso(+d - ((d.getUTCDay() + 6) % 7) * DAY)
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
  return [...groups].map(([key,steps]) => ({
    label: mode === 4 ? key : dateText(mode === 7 ? key + "-01" : key, locale,
      mode === 7 ? { month:"short" } : unit === "week" ? { weekday:"short" } : {day:"numeric"}),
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
  const cards: ArtCard[] = [];
  const add = (index: number, extras: number[]) => {
    const m = metrics[index];
    if (m.value) cards.push({eyebrow:title,title:m.value,subtitle:m.label,
      stats:extras.flatMap(i => metrics[i].value ? [{label:metrics[i].label,value:metrics[i].value!}] : [])});
  };
  add(0,[7,2]);
  add(2,[1,5]);
  if (d.total > 0) {
    cards.push({eyebrow:t.best, title:dateText(d.best.date,locale,{month:"long",day:"numeric",year:"numeric"}),
      subtitle:`${n(d.best.steps)} ${t.steps}`,stats:[{label:t.daily,value:n(d.average)}]});
    if (d.days[0].date.slice(0,7) !== d.days.at(-1)!.date.slice(0,7)) {
      const months = new Map<string,number>();
      for (const day of d.days) {
        const k = day.date.slice(0,7);
        months.set(k, (months.get(k) ?? 0) + day.steps);
      }
      const [key, steps] = [...months].sort((a,b) => b[1]-a[1])[0];
      cards.push({eyebrow:t.bestMonth,title:dateText(key+"-01",locale,{month:"long",year:"numeric"}),
        subtitle:`${n(steps)} ${t.steps}`,stats:[]});
    }
    if (d.tracked >= 7) {
      const weekday = new Date(Date.UTC(2026,0,4+d.topDay)).toLocaleDateString(locale,{weekday:"long",timeZone:"UTC"});
      cards.push({eyebrow:t.daily,title:weekday,subtitle:`${n(d.means[d.topDay])} ${t.steps}`,
        stats:[{label:title,value:n(d.average)}]});
    }
    cards.push({eyebrow:title,title:metrics[4].value!,subtitle:t.streak,
      stats:[{label:t.day10,value:n(d.goalDays)}]});
  }
  add(3,[6,1]);
  add(1,[5,2]);
  if (!d.minutes && d.kcal) add(5,[]);
  if (d.total) cards.push({eyebrow:t.movement,title:styles[d.personality],subtitle:title,stats:stats.slice(0,3)});
  cards.push({eyebrow:t.finished,title,subtitle:`${t.tracked}: ${n(d.days.length)}`,stats:stats.slice(0,6)});
  return { metrics, cards };
}
