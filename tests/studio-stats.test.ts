import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { studioLabels } from "../app/studioLabels";
import { palette } from "../lib/artwork";
import { languages } from "../lib/copy";

test("Studio keeps the artwork stats without a selection field in any layout", async t => {
  // Node doesn't load Next CSS modules when rendering the dialog in isolation.
  require.extensions[".css"] = () => {};
  t.after(() => { delete require.extensions[".css"]; });
  const { default: Studio } = await import("../app/Studio");
  for (const locale of Object.keys(languages)) {
    assert.ok(!("stats" in studioLabels(locale)), locale);
  }
  for (const layout of ["Story", "Poster", "Race bib", "Receipt"] as const) {
    const html = renderToStaticMarkup(createElement(Studio, {
      storyLabel: "Stories", applyDesign() {}, close() {}, locale: "en", ratio: "16:9", onRatioChange() {},
      card: {
        scene: { kind: "steps" }, eyebrow: "2026", title: "42,000", subtitle: "Steps",
        stats: [{ label: "Daily average", value: "6,000" }, { label: "Distance", value: "30 km" }],
        design: { layout, tone: palette[0] },
      },
    }));
    assert.doesNotMatch(html, /Stats to show|type="checkbox"/, layout);
    assert.match(html, /Poster/);
    assert.match(html, /<canvas[^>]*width="1920" height="1080"/);
    assert.match(html, /<input type="radio"[^>]*checked="" value="16:9"/);
    assert.match(html, /Apply to all slides|Restore original slides/);
    assert.match(html, /<canvas[^>]*Daily average: 6,000\. Distance: 30 km/, layout);
  }
});
