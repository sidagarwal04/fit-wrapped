import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import DashboardOptions from "../app/DashboardOptions";
import manifest from "../app/manifest";
import { copy, languages } from "../lib/copy";
import { recoveryCopy } from "../lib/recovery-copy";

test("installed shortcuts match the two dashboard tabs", () => {
  assert.deepEqual(manifest().shortcuts, [
    { name: "My Fit Wrapped", url: "/?view=overview" },
    { name: "Workouts", url: "/?view=workouts" },
  ]);
  assert.doesNotMatch(manifest().description!, /matchup|challenge/i);
});

test("one collapsed, localized options menu offers only relevant dashboard actions", () => {
  assert.equal(copy("en").moreOptions,"More options");
  for (const locale of Object.keys(languages)) {
    const t = copy(locale);
    if (locale !== "en") assert.notEqual(t.moreOptions,copy("en").moreOptions,locale);
    for (const [source, configured, canRecover, extra] of [
      ["Takeout", true, false, t.connect],
      ["Apple Health", true, false, t.connect],
      ["Takeout", false, false, null],
      ["Google Health", true, false, null],
      ["Google Health", true, true, recoveryCopy(locale).title],
      ["Google Health + Takeout", true, true, recoveryCopy(locale).title],
      ["Google Health + Takeout", true, false, null],
    ] as const) {
      const html = renderToStaticMarkup(createElement(DashboardOptions, {
        locale, source, configured, canRecover, onSelect() {},
      }));
      const [trigger, menu] = html.split('<div role="menu"');
      assert.ok(trigger.includes(`aria-label="${t.moreOptions}"`),locale);
      assert.match(trigger,/aria-haspopup="menu" aria-expanded="false"/);
      assert.equal(trigger.replace(/<[^>]*>/g,""),"");
      assert.match(menu,/ hidden=""/);
      const actions = [...menu.matchAll(/<button role="menuitem"[^>]*aria-haspopup="dialog"[^>]*>(.*?)<\/button>/gs)];
      assert.deepEqual(actions.map(a => a[1].replace(/<[^>]*>/g,"")), [t.upload,extra,t.privacy].filter(Boolean),locale);
    }
  }
});

test("the localized dashboard has two tabs with shared period controls and inline workouts", async t => {
  // The Node renderer doesn't load Next CSS or resolve next/dynamic chunks.
  require.extensions[".css"] = () => {};
  t.after(() => { delete require.extensions[".css"]; });
  const { default: Dashboard } = await import("../app/Dashboard");
  const { default: Workouts } = await import("../app/Workouts");
  const days = ["2025-12-01","2026-01-01"].map(date => ({
    date, steps:1234, workouts:[{date, type:"Running", minutes:20}],
  }));
  assert.equal(copy("en").overview,"My Fit Wrapped");
  assert.equal(copy("en").workouts,"Workouts");
  for (const locale of Object.keys(languages)) {
    const labels = copy(locale);
    assert.match(labels.overview,/Fit Wrapped/,locale);
    if (locale !== "en") assert.notEqual(labels.overview,copy("en").overview,locale);
    assert.ok(labels.step2.includes(labels.overview),locale);
    for (const tab of ["overview","workouts"] as const) {
      const html = renderToStaticMarkup(createElement(Dashboard, {
        account:{days, tab, source:"Takeout"}, locale, selectTab() {},
      }));
      const nav = html.match(/<nav>(.*?)<\/nav>/s)?.[1] ?? "";
      const buttons = [...nav.matchAll(/<button aria-pressed="(true|false)">(.*?)<\/button>/gs)];
      assert.deepEqual(buttons.map(b => [b[1],b[2].replace(/<[^>]*>/g,"")]), [
        [String(tab === "overview"),labels.overview],
        [String(tab === "workouts"),labels.workouts],
      ],locale);
      assert.doesNotMatch(html, /<dialog|matchups?|challenge/i);
      assert.doesNotMatch(html, /Takeout|source-tag|source-menu|fit-recover/);
      for (const label of [labels.week,labels.month,labels.year]) assert.ok(html.includes(`>${label}</button>`),locale);
      assert.ok(html.includes(`aria-label="${labels.range}"`),locale);
      assert.equal(html.includes(`<h1>${labels.workouts}</h1>`),tab === "workouts",locale);
      assert.equal(html.includes('id="wrap-name"'),tab === "overview",locale);
      assert.equal(html.includes('id="achievements-title"'),tab === "overview",locale);
    }
    const feed = renderToStaticMarkup(createElement(Workouts,{days,locale,period:"2026"}));
    assert.doesNotMatch(feed, /<dialog/);
    assert.match(feed, /type="search"/);
    assert.match(feed, /<select/);
    assert.equal(feed.match(/<details/g)?.length,2,locale);
  }
});
