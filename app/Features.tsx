import { CirclePlay, Dumbbell, Trophy, Users } from "lucide-react";
import type { Copy } from "../lib/copy";

export default function Features({ t }: { t: Copy }) {
  const features = [
    { icon: CirclePlay, title: t.monthlies, body: t.desc1 },
    { icon: Trophy, title: t.achievements, body: t.desc2 },
    { icon: Users, title: t.matchups, body: t.desc3 },
    { icon: Dumbbell, title: t.workoutHistory, body: t.desc4 },
  ];
  return <section id="features">
    <h2>{t.section}</h2>
    <ul className="features">
      {features.map(({ title, body, icon: Icon }, i) =>
        <li key={title}>
          <span className={`tone tone-${i}`} aria-hidden="true"><Icon size={24}/></span>
          <h3>{title}</h3>
          <p>{body}</p>
        </li>)}
    </ul>
  </section>;
}
