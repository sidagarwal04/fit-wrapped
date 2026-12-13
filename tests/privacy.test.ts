import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Privacy from "../app/Privacy";
import RememberActivity from "../app/RememberActivity";
import { privacyCopy } from "../app/privacy-copy";
import { copy, languages } from "../lib/copy";

test("Privacy only offers to clear loaded activity, in every interface language", () => {
  for (const locale of Object.keys(languages)) {
    const t = privacyCopy(locale);
    const visitor = renderToStaticMarkup(createElement(Privacy, { locale }));
    const dashboard = renderToStaticMarkup(createElement(Privacy, { locale, onClear() {} }));
    assert.ok(visitor.includes(t.visitor), locale);
    assert.doesNotMatch(visitor, /<button/);
    assert.ok(!dashboard.includes(t.visitor), locale);
    assert.ok(dashboard.includes(t.loaded) && dashboard.includes(t.clear), locale);
    assert.match(dashboard, /id="clear-info".*<button[^>]*aria-describedby="clear-info".*<\/button>.*<details>/);
    assert.ok(copy(locale).sessionInfo.includes(copy(locale).privacy), locale);
    assert.ok(!copy(locale).sessionInfo.includes(copy(locale).leave), locale);
    if (locale !== "en") assert.notEqual(t.clear, privacyCopy("en").clear, locale);
  }
});

test("both Privacy views cover data handling and link directly to Google controls and policy", () => {
  for (const locale of Object.keys(languages)) {
    const t = privacyCopy(locale);
    for (const onClear of [undefined, () => {}]) {
      const html = renderToStaticMarkup(createElement(Privacy, { locale, onClear }));
      for (const text of [t.saved, t.refresh, t.limits, t.local, t.sharing, t.google, t.signIn,
        t.revoke, t.policy, t.legacy]) {
        assert.ok(text && html.includes(text), `${locale}: ${text}`);
      }
      assert.ok(!("matchups" in t),locale);
      assert.doesNotMatch(html, /matchups?|challenges?|submitted scores/i);
      assert.match(html, /href="https:\/\/myaccount.google.com\/connections"/);
      assert.match(html, /href="https:\/\/developers.google.com\/terms\/api-services-user-data-policy"/);
    }
  }
});

test("the remember choice, saved status, warnings and explicit upgrade are localized", () => {
  for (const locale of Object.keys(languages)) {
    const t = privacyCopy(locale);
    for (const checked of [true,false]) {
      const html = renderToStaticMarkup(createElement(RememberActivity, {locale, checked, onChange() {}}));
      assert.match(html, /<label><input type="checkbox" aria-describedby="([^"]+)".*<small id="\1">/);
      assert.equal(html.includes('checked=""'),checked);
      assert.ok(html.includes(t.remember) && html.includes(copy(locale).sessionInfo),locale);
    }
    const upgrade = renderToStaticMarkup(createElement(Privacy, {locale, retention:"tab", onClear() {}, onRemember() {}}));
    assert.ok(upgrade.includes(t.remember) && upgrade.includes(t.status.tab),locale);
    const combined = renderToStaticMarkup(createElement(Privacy, {
      locale, source:"Google Health + Takeout", retention:"tab", onClear() {}, onRemember() {},
    }));
    assert.ok(combined.includes(copy(locale).data) && combined.includes("Google Health + Takeout"),locale);
    assert.ok(combined.includes(t.combined) && combined.includes(t.status.tab) && combined.includes(t.clear),locale);
    const restored = renderToStaticMarkup(createElement(Privacy, {locale, retention:"saved", onClear() {}}));
    assert.ok(restored.includes(t.status.saved) && restored.includes(t.clear) && !restored.includes(t.remember),locale);
    if (locale !== "en") {
      for (const key of ["remember","combined","replace","clearFailed"] as const) assert.notEqual(t[key],privacyCopy("en")[key],locale);
      for (const key of ["saved","tab","memory","fallback"] as const) assert.notEqual(t.status[key],privacyCopy("en").status[key],locale);
    }
  }
});
