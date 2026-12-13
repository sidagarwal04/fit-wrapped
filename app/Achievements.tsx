import { CalendarCheck, Dumbbell, Flame, Footprints, Route } from "lucide-react";
import type { Achievement } from "../lib/achievements";
import type { Copy } from "../lib/copy";

const icons = { steps:Footprints, streak:Flame, distance:Route, workouts:Dumbbell, month:CalendarCheck };

export default function Achievements({ earned, period, t }: {
  earned: Achievement[]; period: string; t: Copy;
}) {
  return <section className="achievements" aria-labelledby="achievements-title">
    <header>
      <h2 id="achievements-title">{t.achievements}</h2>
      <span>{period}</span>
    </header>
    {earned.length ? <ul role="list">
      {earned.map(({kind,title,detail}) => {
        const Icon = icons[kind];
        return <li key={kind} data-kind={kind}>
          <span aria-hidden="true"><Icon size={23} strokeWidth={2.2}/></span>
          <div><h3>{title}</h3><p>{detail}</p></div>
        </li>;
      })}
    </ul> : <p>{t.noAchievements}</p>}
  </section>;
}
