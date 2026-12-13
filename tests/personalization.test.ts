import assert from "node:assert/strict";
import test from "node:test";
import { storyLabel } from "../lib/artwork";
import { copy, languages } from "../lib/copy";
import { highlights } from "../lib/periods";
import { displayName, limitName, nameLabels, personalizeCards } from "../lib/personalization";
import { summarize } from "../lib/recap";

test("display names keep Unicode graphemes, normalize whitespace and ignore invisible input", () => {
  assert.equal(displayName("  Zoë\t  李  \u202e"), "Zoë 李");
  assert.equal(displayName("  \u200b\u200d\u2069\n"), "");
  const name = "あ".repeat(19) + "👩🏾‍🚀";
  assert.equal(limitName(name + "more"), name);
  assert.equal(displayName("e\u0301".repeat(21)), "é".repeat(20));
});

test("personalization covers every localized story label without modifying the original deck", () => {
  const recap = summarize([{date: "2026-04-12", steps: 7012}])!;
  for (const locale of Object.keys(languages)) {
    const [label, hint] = nameLabels(locale);
    assert.ok(label && hint);
    if (locale !== "en") assert.notEqual(hint, nameLabels("en")[1]);
    const { cards } = highlights(recap, "2026", locale, copy(locale));
    const named = personalizeCards(cards, "Noé");
    for (const [i, card] of named.entries()) {
      assert.equal(storyLabel(card), `Noé · ${storyLabel(cards[i])}`);
      assert.deepEqual(card, {...cards[i], displayName: "Noé"});
      assert.equal(cards[i].displayName, undefined);
    }
    assert.equal(personalizeCards(cards, displayName("  ")), cards);
  }
});
