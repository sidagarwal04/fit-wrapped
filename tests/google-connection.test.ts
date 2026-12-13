import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import GoogleConnection from "../app/GoogleConnection";
import { copy, languages } from "../lib/copy";

function dialog(locale: string, unlinked: boolean, configured = true) {
  return renderToStaticMarkup(createElement(GoogleConnection, {
    t: copy(locale), configured, unlinked, onGoogle() {}, onImport() {},
  }));
}

test("setup is optional before sign-in and visible immediately for unlinked accounts", () => {
  for (const locale of Object.keys(languages)) {
    const t = copy(locale);
    const initial = dialog(locale, false);
    const unlinked = dialog(locale, true);
    assert.ok(initial.includes(t.healthRequired) && initial.includes(t.googleInfo), locale);
    assert.ok(!initial.includes(t.unlinkedInfo), locale);
    assert.match(initial, /<details[^>]*><summary>.*<\/summary>.*<\/details>.*href="\/api\/google\?start"/);
    assert.ok(unlinked.includes(t.unlinkedInfo) && unlinked.includes(t.retry), locale);
    assert.doesNotMatch(unlinked, /<details/);
    assert.match(unlinked, /href="https:\/\/fitbit\.google\.com\/auth\/signup" target="_blank"/);
    for (const html of [initial, unlinked]) {
      for (const line of [t.linkProfile, t.syncFit, t.linkHistory, t.historyAccess, t.linkReturn, t.importFit]) {
        assert.ok(line && html.includes(line), `${locale}: ${line}`);
      }
      assert.ok(!html.includes(t.sessionInfo), locale);
      assert.match(html, /<button[^>]*>\(.*\)<\/button>/);
      assert.equal(html.match(/href="\/api\/google\?start"/g)?.length, 1);
    }
  }
});

test("unconfigured sign-in still offers file import without an OAuth link", () => {
  const html = dialog("en", false, false);
  assert.ok(html.includes(copy("en").setup) && html.includes(copy("en").importFit));
  assert.doesNotMatch(html, /href="\/api\/google/);
});
