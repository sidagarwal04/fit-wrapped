import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Features from "../app/Features";
import { copy, languages } from "../lib/copy";

test("public features are three localized descriptions, not controls", () => {
  for (const locale of Object.keys(languages)) {
    const t = copy(locale);
    const html = renderToStaticMarkup(createElement(Features, { t }));
    assert.doesNotMatch(html, /<(?:a|button|input|select|textarea|summary)\b|tabindex=|role="(?:button|link)"|lucide-arrow/i, locale);
    const items = html.match(/<li\b[^>]*>.*?<\/li>/gs) ?? [];
    assert.equal(items.length, 3, locale);
    const titles = [t.monthlies, t.achievements, t.workoutHistory];
    const bodies = [t.desc1, t.desc2, t.desc3];
    assert.ok(t.desc2.includes(t.overview), locale);
    items.forEach((item, i) => {
      assert.equal(item.match(/<svg\b/g)?.length, 1, locale);
      assert.ok(item.includes(renderToStaticMarkup(createElement("h3", null, titles[i]))), locale);
      assert.ok(item.includes(renderToStaticMarkup(createElement("p", null, bodies[i]))), locale);
    });
  }
});
