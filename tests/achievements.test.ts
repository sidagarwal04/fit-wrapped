import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Achievements from "../app/Achievements";
import manifest from "../app/manifest";
import { achievements } from "../lib/achievements";
import { copy, languages } from "../lib/copy";
import { periods, type Unit } from "../lib/periods";
import { DAY, iso, summarize, type Day } from "../lib/recap";

const en = copy("en");
const history = Array.from({length:101}, (_,i) => {
  const date = iso(Date.UTC(2026,0,1) + i * DAY);
  return { date, steps:10_000, meters:1000, workouts:[{date, type:"Yoga", minutes:20}] };
});

function earned(days: Day[], unit: Unit = "year") {
  const range = periods(days,unit,"en",en)[0];
  const data = summarize(days,range);
  assert.ok(data);
  return achievements(data,unit,"en",en);
}

test("only the highest earned step and workout tiers appear, dated to the crossing day", () => {
  const before = earned([...history.slice(0,99), {date:"2026-04-10",steps:9999}]);
  assert.equal(before.find(a => a.kind === "steps")?.title,"500,000-Step Club");
  assert.equal(before.find(a => a.kind === "workouts")?.title,"50-Workout Club");
  const after = earned(history);
  assert.deepEqual(after.map(a => a.kind),["steps","streak","distance","workouts"]);
  assert.deepEqual(after[0], {kind:"steps",title:"Million Steps Club",detail:"Apr 10, 2026"});
  assert.deepEqual(after[3], {kind:"workouts",title:"100-Workout Club",detail:"Apr 10, 2026"});
  assert.deepEqual(earned([history[0],history[0]]),earned([history[0]]));
});

test("period boundaries reset all totals and streaks, including weeks crossing a year", () => {
  const days = [
    { date:"2025-12-28", steps:1_000_000, meters:999_999, workouts:[{date:"2025-12-28",type:"Yoga",minutes:15}] },
    { date:"2025-12-31", steps:10_000, meters:2500 },
    { date:"2026-01-01", steps:10_001, meters:2500 },
  ];
  const week = earned(days,"week");
  assert.deepEqual(week.map(a => a.kind),["steps","streak","distance"]);
  assert.match(week[1].detail,/2 days.*Dec 31.*Jan 1/);
  assert.equal(week[2].detail,"1 × 5 km");
  for (const unit of ["month","year"] as const) {
    assert.deepEqual(earned(days,unit),[{kind:"steps",title:"10,000-Step Club",detail:"Jan 1, 2026"}]);
  }
  assert.equal(earned(days,"all").length,5);
});

test("missing steps, date gaps and sub-threshold days break the longest streak", () => {
  const badges = earned([
    {date:"2026-02-01",steps:10_000}, {date:"2026-02-02",steps:1_000_000,missingSteps:true},
    {date:"2026-02-03",steps:10_000}, {date:"2026-02-04",steps:9999},
    {date:"2026-02-05",steps:10_000}, {date:"2026-02-07",steps:10_000},
    {date:"2026-02-08",steps:10_000},
  ]);
  assert.equal(badges[0].title,"50,000-Step Club");
  assert.match(badges[1].detail,/2 days.*Feb 7.*8/);
});

test("distance equivalents use exact daily metres, never rounded totals or session distances", () => {
  const date = "2026-01-01";
  function distance(meters?: number) {
    return earned([{date,steps:0,missingSteps:true,meters,
      workouts:[{date,type:"Cycling",minutes:70,meters:50_000}]}]).find(a => a.kind === "distance");
  }
  for (const value of [undefined,NaN,-1,4999.999]) assert.equal(distance(value),undefined);
  assert.equal(distance(9999.999)?.detail,"1 × 5 km");
  assert.equal(distance(21_097.499)?.detail,"2 × 10 km");
  assert.equal(distance(21_097.5)?.title,en.halfEquivalent);
  assert.equal(distance(42_194.999)?.detail,"1 × 21.0975 km");
  assert.equal(distance(42_195)?.title,en.marathonEquivalent);
  assert.equal(distance(84_390)?.detail,"2 × 42.195 km");
});

test("best month compares recorded months across years and skips missing data or ties", () => {
  const jan = {date:"2025-01-01",steps:900};
  const feb = {date:"2025-02-01",steps:1200};
  const nextJan = {date:"2026-01-01",steps:900};
  assert.deepEqual(earned([jan, feb, nextJan],"all"),[{kind:"month",title:en.peakSteps,detail:"Feb 2025 · 1,200"}]);
  assert.deepEqual(earned([jan,nextJan],"all"),[]);
  assert.deepEqual(earned([jan,{...feb,missingSteps:true}]),[]);
  assert.deepEqual(earned([jan]),[]);
});

test("sparse records never substitute demo activity or infer unavailable metrics", () => {
  const date = "2026-01-01";
  const blank = {date,steps:0,missingSteps:true};
  assert.deepEqual(earned([{...blank,minutes:120,kcal:450}]),[]);
  assert.deepEqual(earned([{...blank,minutes:5,workouts:[
    {date,minutes:0,type:"Yoga"}, {date:"2025-12-31",minutes:15,type:"Yoga"},
  ]}]),[]);
  assert.deepEqual(earned([{...blank,workouts:[{date,minutes:15,type:"Yoga"}]}]),
    [{kind:"workouts",title:en.workoutLogged,detail:"Jan 1, 2026"}]);
  assert.deepEqual(earned([{...blank,meters:5000}]).map(a => a.kind),["distance"]);
});

test("localized achievements render as one named section, not a navigation destination", () => {
  assert.deepEqual(manifest().shortcuts?.map(s => s.url),["/?view=overview","/?view=workouts","/?view=matchups"]);
  const data = summarize(history.slice(0,60))!;
  for (const locale of Object.keys(languages)) {
    const t = copy(locale);
    const badges = achievements(data,"year",locale,t);
    const render = (earned: typeof badges) => renderToStaticMarkup(createElement(Achievements,{earned,period:"2026",t}));
    const html = render(badges);
    assert.ok(html.includes(`<h2 id="achievements-title">${t.achievements}</h2>`));
    assert.equal(html.match(/<li /g)?.length,5);
    assert.doesNotMatch(html,/\{n\}|undefined|NaN|<button|<a /);
    assert.ok(render([]).includes(t.noAchievements));
  }
});
