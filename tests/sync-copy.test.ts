import assert from "node:assert/strict";
import test from "node:test";
import { syncCopy } from "../app/sync-copy";
import { languages } from "../lib/copy";
import { faq } from "../lib/faq";

test("every supported language has localized account sync controls and disclosures", () => {
  const english = syncCopy("en");
  for (const locale of Object.keys(languages)) {
    const t = syncCopy(locale);
    for (const key of Object.keys(english) as (keyof typeof english)[]) {
      assert.ok(t[key].trim(), `${locale}: ${key}`);
      if (locale !== "en") assert.notEqual(t[key], english[key], `${locale}: ${key}`);
    }
    assert.match(t.consent, /Fit Wrapped/, locale);
    assert.match(t.disclosure, /Google/, locale);
    for (const term of ["Google Fit", "Takeout", "Fit Wrapped", "Netlify", "ZIP", "Google Health"]) {
      assert.ok(t.privacy.includes(term), `${locale}: ${term}`);
    }
    for (const term of ["Google Health", "Google Fit", "Takeout"]) {
      assert.ok(faq(locale).privacy[1].includes(term), `${locale} FAQ: ${term}`);
    }
  }
});

test("sync copy handles locale variants and falls back to English", () => {
  assert.equal(syncCopy("pt-BR"), syncCopy("pt"));
  assert.equal(syncCopy("FR_CA"), syncCopy("fr"));
  assert.equal(syncCopy("unknown"), syncCopy("en"));
  assert.equal(syncCopy("constructor"), syncCopy("en"));
});
