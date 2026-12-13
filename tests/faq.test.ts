import assert from "node:assert/strict";
import test from "node:test";
import { privacyCopy } from "../app/privacy-copy";
import { copy, languages } from "../lib/copy";
import { faq } from "../lib/faq";

test("each homepage language has a distinct translation of every FAQ topic", () => {
  const english = faq("en");
  const topics = Object.keys(english);
  for (const locale of Object.keys(languages)) {
    const entries = faq(locale);
    assert.deepEqual(Object.keys(entries), topics, locale);
    const questions = new Set<string>();
    for (const [key, [question, answer]] of Object.entries(entries)) {
      const topic = `${locale}: ${key}`;
      assert.ok(question.trim() && answer.trim(), topic);
      assert.ok(!questions.has(question), topic);
      questions.add(question);
      if (locale !== "en") {
        const original = english[key as keyof typeof english];
        assert.notEqual(question, original[0], topic);
        assert.notEqual(answer, original[1], topic);
      }
    }
  }
});

test("localized answers identify the supported imports and dashboard controls", () => {
  for (const locale of Object.keys(languages)) {
    const t = copy(locale);
    const { google, fit, apple, achievements, workouts } = faq(locale);
    assert.match(google.join(" "), /Google Fit(?!bit)/, locale);
    assert.match(google.join(" "), /Google Health/, locale);
    assert.ok(fit[1].includes(t.upload), locale);
    assert.match(fit[1], /ZIP.*Daily activity metrics\.csv/, locale);
    assert.match(apple[1], /ZIP.*export\.xml/, locale);
    assert.ok(achievements[1].includes(t.overview), locale);
    assert.ok(achievements[1].includes(t.achievements), locale);
    assert.match(workouts[1], /km|км/, locale);
  }
});

test("session answers name both dashboard Exit and the post-import Privacy action", () => {
  for (const locale of Object.keys(languages)) {
    const { leave, privacy } = copy(locale);
    const [, answer] = faq(locale).session;
    assert.ok(answer.includes(leave), locale);
    assert.ok(answer.includes(privacy), locale);
    assert.ok(answer.includes(privacyCopy(locale).clear), locale);
  }
});

test("FAQ language variants and fallbacks match the homepage", () => {
  assert.equal(faq("pt-BR"), faq("pt"));
  assert.equal(faq("FR_CA"), faq("fr"));
  assert.equal(faq("unknown"), faq("en"));
  assert.equal(faq("constructor"), faq("en"));
});
