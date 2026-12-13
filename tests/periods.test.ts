import assert from "node:assert/strict";
import test from "node:test";
import { copy, languages } from "../lib/copy";
import { buckets, highlights, periods } from "../lib/periods";
import { demoHistory, summarize, type Day } from "../lib/recap";

const t = copy("en");
const days: Day[] = [
  {date:"2024-02-29",steps:1500},
  {date:"2025-12-31",steps:11000,minutes:20},
  {date:"2026-01-01",steps:12000,minutes:10},
  {date:"2026-01-02",steps:0,missingSteps:true,workouts:[{date:"2026-01-02",type:"Yoga",minutes:25}]},
];

test("weeks cross calendar years, while month selection respects leap days", () => {
  const week = periods(days,"week","en",t)[0];
  assert.equal(week.from,"2025-12-29");
  assert.equal(week.to,"2026-01-04");
  const summary = summarize(days,week)!;
  assert.equal(summary.longest,2);
  assert.equal(summary.average,11500);
  assert.equal(summary.minutes,30);
  assert.equal(summary.workouts.length,1);
  assert.equal(periods(days,"month","en",t).at(-1)?.to,"2024-02-29");
});

test("all-time groups by distinct year and workout-only views don't invent daily metrics", () => {
  const range = periods(days,"all","en",t)[0];
  const summary = summarize(days,range)!;
  assert.deepEqual(buckets(summary,"all","en").map(b => b.steps), [1500,11000,12000]);
  const solo = summarize(days.slice(-1),range)!;
  const {metrics,cards} = highlights(solo,"Yoga","en",t);
  assert.equal(metrics[0].value,undefined);
  assert.equal(metrics[3].value,"1");
  assert.equal(cards[0].subtitle,t.workouts);
  assert.deepEqual(cards.map(c => c.scene?.kind), ["workouts", "summary"]);
  assert.ok(!cards.some(c => c.subtitle === t.steps));
});

test("calendar and weekday scenes use the selected days, preserving gaps and real zeros", () => {
  const input = [
    {date:"2024-01-31",steps:1},
    {date:"2024-02-01",steps:0},
    ...Array.from({length: 5}, (_,i)=>({date:`2024-02-0${i+2}`,steps:100})),
    {date:"2024-02-29",steps:24000},
  ];
  const data = summarize(input,{from:"2024-01-01", to:"2024-12-31"})!;
  const {cards} = highlights(data,"2024","en",t);
  const month = cards.find(c => c.scene?.kind === "month")?.scene;
  assert.ok(month?.kind === "month");
  assert.equal(month.offset, 4);
  assert.equal(month.daily.length, 29);
  assert.equal(month.daily[0], 0);
  assert.equal(month.daily[6], null);
  assert.equal(month.daily.at(-1), 24000);
  const week = cards.find(c=>c.scene?.kind === "weekday")?.scene;
  assert.ok(week?.kind === "weekday");
  assert.equal(week.top, 4);
  assert.equal(week.means[4], 12000);
  assert.equal(week.labels[4], "T");
});

test("localized annual and monthly stories always finish with a summary", () => {
  const history = demoHistory();
  for (const locale of Object.keys(languages)) {
    const labels = copy(locale);
    assert.deepEqual(Object.keys(labels).sort(),Object.keys(t).sort());
    for (const unit of ["month","year"] as const) {
      const period = periods(history,unit,locale,labels)[0];
      const data = summarize(history,period)!;
      const {cards} = highlights(data,period.label,locale,labels);
      assert.deepEqual(cards.map(c=>c.scene?.kind), [
        "steps","distance","best",...(unit==="year" ? ["month"] : []),
        "weekday","streak","workouts","time","style","summary",
      ]);
      assert.equal(cards.at(-1)?.eyebrow,labels.finished);
      assert.equal(cards.at(-1)?.title,period.label);
      assert.ok(cards.every(c => c.title && c.eyebrow && c.subtitle));
    }
  }
});
