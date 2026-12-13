import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Faq from "../app/Faq";
import { privacyCopy } from "../app/privacy-copy";
import { copy, languages } from "../lib/copy";
import { faq } from "../lib/faq";

test("each homepage language has a distinct translation of every FAQ topic", () => {
  const english = faq("en");
  const topics = Object.keys(english);
  assert.ok(!topics.includes("matchups"));
  assert.doesNotMatch(JSON.stringify(english), /challenge|matchups?|overview/i);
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

test("manual recovery answers link to Google Health with localized text", () => {
  for (const locale of Object.keys(languages)) {
    const [question, answer, link] = faq(locale).gaps;
    assert.ok(link, locale);
    assert.match(link.label, /Google Health/, locale);
    if (locale !== "en") assert.notEqual(link.label, faq("en").gaps[2]?.label, locale);
    for (const term of ["Google Health", "Google Fit", "API", "Takeout", "ZIP"]) {
      assert.ok(answer.includes(term), `${locale}: ${term}`);
    }
    const html = renderToStaticMarkup(createElement(Faq, { locale }));
    const entry = html.split("</details>").find(section => section.includes(question));
    assert.ok(entry?.includes(`<a href="https://developers.google.com/health" target="_blank" rel="noopener noreferrer">${link.label}</a>`), locale);
  }
  const [, answer] = faq("en").gaps;
  assert.match(answer, /permission.*Google Health.*only in Google Fit.*closed to new apps/);
  assert.match(answer, /complete.*don’t need a file.*missing days this year without replacing existing records/);
});

test("localized answers identify the supported imports and dashboard controls", () => {
  for (const locale of Object.keys(languages)) {
    const t = copy(locale);
    const { google, fit, apple, achievements, workouts, sharing } = faq(locale);
    assert.match(google.join(" "), /Google Fit(?!bit)/, locale);
    assert.match(google.join(" "), /Google Health/, locale);
    assert.ok(fit[1].includes(t.upload), locale);
    assert.match(fit[1], /ZIP.*Daily activity metrics\.csv/, locale);
    assert.ok(apple[1].includes(t.moreOptions) && apple[1].includes(t.importApple), locale);
    const html = renderToStaticMarkup(createElement(Faq, { locale }));
    assert.ok(html.includes(`<b>${t.refresh}</b>`), locale);
    assert.match(apple[1], /ZIP.*export\.xml/, locale);
    assert.ok(achievements[1].includes(t.overview), locale);
    assert.ok(achievements[1].includes(t.achievements), locale);
    assert.ok(sharing[1].includes(t.overview), locale);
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

test("the platform FAQ distinguishes manual iPhone imports from Android-only Google Fit sync", () => {
  for (const locale of Object.keys(languages)) {
    const [question, answer] = faq(locale).apple;
    assert.match(question, /iPhon/, locale);
    assert.match(answer, /Google Fit/, locale);
    assert.match(answer, /Health Connect|Santé Connect|ヘルスコネクト|헬스 커넥트/, locale);
    assert.match(answer, /Android/, locale);
    assert.match(answer, /manual|ručně|handmatig|manuell|手動|수동|вручную/i, locale);
    assert.ok(answer.includes(copy(locale).upload), locale);
    assert.doesNotMatch(answer, /Takeout|Google Health/, locale);
  }
  const [, answer] = faq("en").apple;
  assert.match(answer, /Apple Health.*doesn’t sync automatically/);
  assert.match(answer, /each update, manually export and import/);
  assert.match(answer, /Health → your profile picture → Export All Health Data/);
  assert.match(answer, /Google Fit sync via Health Connect works only on Android phones/);
});

test("FAQ language variants and fallbacks match the homepage", () => {
  assert.equal(faq("pt-BR"), faq("pt"));
  assert.equal(faq("FR_CA"), faq("fr"));
  assert.equal(faq("unknown"), faq("en"));
  assert.equal(faq("constructor"), faq("en"));
});
