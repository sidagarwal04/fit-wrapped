import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { StoryCard } from "../lib/artwork";
import { copy, languages } from "../lib/copy";

test("demo and personal stories open with a localized speed slider and reset", async t => {
  require.extensions[".css"] = () => {};
  t.after(() => { delete require.extensions[".css"]; });
  const { default: Story } = await import("../app/Story");
  const cards: StoryCard[] = [{scene: {kind: "steps"}, eyebrow: "2026", title: "42", subtitle: "Steps", stats: []}];
  for (const locale of Object.keys(languages)) {
    const labels = copy(locale);
    if (locale !== "en") {
      assert.notEqual(labels.speed, copy("en").speed, locale);
      assert.notEqual(labels.resetSpeed, copy("en").resetSpeed, locale);
    }
    for (const actions of [{ demoActions: createElement("button") }, { applyDesign() {} }]) {
      const html = renderToStaticMarkup(createElement(Story, { cards, t: labels, close() {}, ...actions }));
      assert.ok(html.includes(`<label>${labels.speed}<input type="range"`), locale);
      const slider = html.match(/<input type="range"[^>]*>/)?.[0] ?? "";
      for (const attribute of ['min="0.5"', 'max="2"', 'step="0.1"', 'value="1"', 'aria-valuetext="1×"']) {
        assert.ok(slider.includes(attribute), attribute);
      }
      assert.ok(html.includes(`aria-label="${labels.resetSpeed}"`), locale);
    }
  }
});
