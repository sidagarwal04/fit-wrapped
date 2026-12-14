import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { storyLabel } from "../lib/artwork";
import { copy, languages } from "../lib/copy";
import { highlights } from "../lib/periods";
import { summarize } from "../lib/recap";
import { storyDeck } from "../lib/story-invite";

test("demo and personal stories open with a localized speed slider and reset", async t => {
  require.extensions[".css"] = () => {};
  t.after(() => { delete require.extensions[".css"]; });
  const { default: Story } = await import("../app/Story");
  const data = summarize([{date:"2026-08-01", steps:0, missingSteps:true, kcal:42}])!;
  for (const locale of Object.keys(languages)) {
    const labels = copy(locale);
    const source = highlights(data, "2026", locale, labels).cards;
    if (locale !== "en") {
      assert.notEqual(labels.speed, copy("en").speed, locale);
      assert.notEqual(labels.resetSpeed, copy("en").resetSpeed, locale);
    }
    for (const actions of [{ demoActions: createElement("button") }, { applyDesign() {} }]) {
      const demo = "demoActions" in actions;
      const cards = demo ? source.map(c => ({...c, demoLabel:labels.sample})) : source;
      const html = renderToStaticMarkup(createElement(Story, { cards, locale, close() {}, ...actions }));
      assert.ok(html.includes(`aria-label="${storyLabel(storyDeck(cards, locale)[0])}"`), locale);
      assert.ok(html.includes("Fit Wrapped · 1/4"));
      assert.equal(html.match(/aria-current="true"/g)?.length, 1);
      assert.equal(html.includes(`>${labels.design}</button>`), false);
      assert.equal(html.includes(`>${labels.image}</button>`), !demo);
      assert.equal(html.includes(`>${labels.video}</button>`), !demo);
      const picker = html.match(/<fieldset class="fw-ratios".*?<\/fieldset>/)?.[0];
      assert.equal(!!picker, !demo);
      if (picker) {
        assert.equal(picker.includes('aria-label="Aspect ratio"'), locale === "en");
        assert.deepEqual([...picker.matchAll(/value="([^"]+)"/g)].map(m => m[1]), ["9:16", "16:9", "1:1"]);
        assert.match(picker, /checked="" value="9:16"/);
      }
      assert.ok(html.includes(`<label>${labels.speed}<input type="range"`), locale);
      const slider = html.match(/<input type="range"[^>]*>/)?.[0] ?? "";
      for (const attribute of ['min="0.5"', 'max="4"', 'step="0.1"', 'value="1"', 'aria-valuetext="1×"']) {
        assert.ok(slider.includes(attribute), attribute);
      }
      assert.ok(html.includes(`aria-label="${labels.resetSpeed}"`), locale);
    }
  }
});
