import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import AppleImport from "../app/AppleImport";
import DashboardOptions, { lastUpdated } from "../app/DashboardOptions";
import GoogleConnection from "../app/GoogleConnection";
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

test("Google refresh is separate from a single localized dropdown of relevant actions", () => {
  assert.equal(copy("en").moreOptions,"More options");
  assert.equal(copy("en").importApple,"Import Apple Health");
  for (const locale of Object.keys(languages)) {
    const t = copy(locale);
    if (locale !== "en") for (const key of ["moreOptions","importApple","chooseApple","invalidApple","replaceApple","endSync",
      "refresh","updated","replaceGoogle","replace","refreshHelp","refreshFailed"] as const) {
      assert.notEqual(t[key],copy("en")[key],`${locale} ${key}`);
    }
    const recovery = recoveryCopy(locale).title;
    for (const [source, configured, refresh, items] of [
      ["Takeout", true, false, [t.importApple,t.connect]],
      ["Apple Health", true, false, [t.importApple,t.connect]],
      ["Takeout", false, false, [t.importApple]],
      ["Apple Health", false, false, [t.importApple]],
      ["Google Health", true, true, [t.importApple,recovery]],
      ["Google Health", false, false, [t.importApple,recovery]],
      ["Google Health + Takeout", true, true, [t.importApple,recovery]],
      ["Google Health + Takeout", false, false, [t.importApple,recovery]],
    ] as const) {
      const html = renderToStaticMarkup(createElement(DashboardOptions, {
        locale, source, configured, onSelect() {},
      }));
      const [trigger, menu] = html.split('<div role="menu"');
      assert.equal(html.match(/aria-haspopup="menu"/g)?.length,1,locale);
      assert.ok(trigger.includes(`aria-label="${t.moreOptions}"`),locale);
      assert.match(trigger,/aria-haspopup="menu" aria-expanded="false"/);
      assert.equal(trigger.replace(/<[^>]*>/g,""),refresh ? t.refresh : t.moreOptions,locale);
      assert.equal(trigger.includes(`aria-haspopup="dialog" aria-label="${t.refresh}"`),refresh,locale);
      assert.doesNotMatch(html,/aria-describedby|<small|lucide-ellipsis/);
      assert.match(menu,/ hidden=""/);
      const actions = [...menu.matchAll(/<button role="menuitem"[^>]*aria-haspopup="dialog"[^>]*>(.*?)<\/button>/gs)];
      assert.deepEqual(actions.map(a => a[1].replace(/<[^>]*>/g,"")), items,locale);
    }
  }
});

test("last updated uses elapsed time and localized units, including clock skew", () => {
  const start = Date.UTC(2026,11,10);
  for (const locale of Object.keys(languages)) {
    const relative = new Intl.RelativeTimeFormat(locale,{numeric:"auto"});
    for (const [delta,n,unit] of [[-100,0,"second"],[5000,0,"second"],[125000,-2,"minute"],
      [7200000,-2,"hour"],[172800000,-2,"day"]] as const) {
      assert.ok(lastUpdated(locale,start,start+delta).includes(relative.format(n,unit)),locale);
    }
  }
  assert.equal(lastUpdated("en",start,start+172800000),"Last updated 2 days ago");
});

test("dashboard dialogs never offer the standalone Fit import as a way to update activity", () => {
  for (const locale of Object.keys(languages)) {
    const t = copy(locale);
    const apple = renderToStaticMarkup(createElement(AppleImport, {
      locale, source:"Google Health", hasSync:true, remember:true, onCancel() {}, onReplace() {},
    }));
    assert.match(apple,/accept="\.zip,\.xml"/);
    assert.ok(apple.includes(t.appleFile) && apple.includes(t.chooseApple),locale);
    assert.doesNotMatch(apple,/Google Fit|Takeout|CSV/i);
    assert.match(t.replaceApple,/\{source\}/);
    const google = renderToStaticMarkup(createElement(GoogleConnection, {
      t, configured:true, unlinked:false, onGoogle() {},
    }));
    assert.match(google,/href="\/api\/google\?start"/);
    assert.ok(!google.includes(t.importFit),locale);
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
        account:{days, tab, source:"Takeout"}, locale, selectTab() {}, configured:true, onAction() {},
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
      const google = renderToStaticMarkup(createElement(Dashboard, {
        account:{days,tab,source:"Google Health"}, locale, selectTab() {}, configured:true, onAction() {},
      }));
      const controls = google.split('class="dash-controls">')[1].split('class="period-switch">')[0];
      assert.ok(controls.includes(`aria-label="${labels.refresh}"`),locale);
      assert.ok(controls.includes(`aria-label="${labels.moreOptions}"`),locale);
    }
    const feed = renderToStaticMarkup(createElement(Workouts,{days,locale,period:"2026"}));
    assert.doesNotMatch(feed, /<dialog/);
    assert.match(feed, /type="search"/);
    assert.match(feed, /<select/);
    assert.equal(feed.match(/<details/g)?.length,2,locale);
  }
});
