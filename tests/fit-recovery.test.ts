import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { strToU8, zipSync } from "fflate";
import FitRecovery from "../app/FitRecovery";
import { privacyCopy } from "../app/privacy-copy";
import { copy, languages } from "../lib/copy";
import { faq } from "../lib/faq";
import { coverageGap, mergeFitDays } from "../lib/fit-recovery";
import { FileAccessError, readFitZip, recoverFitZip } from "../lib/import";
import { DAY, iso, summarize, type Day } from "../lib/recap";
import { recoveryCopy } from "../lib/recovery-copy";
import { csvLimit, FitEntryTooLarge } from "../lib/takeout";

const today = "2026-12-13";
const health = "Google Health";
const record = (date: string): Day => ({ date, steps: 100 });
const span = (first: string, count: number) =>
  Array.from({ length: count }, (_, i) => record(iso(Date.parse(first) + i * DAY)));
const partial = span("2026-09-22", 83);

test("only missing full calendar months at the start or between Google records qualify", () => {
  assert.equal(partial.at(-1)?.date, today);
  assert.deepEqual(coverageGap(health, [...partial].reverse().concat(partial[0]), today),
    { first: "2026-09-22", count: 83, kind: "start" });
  assert.deepEqual(coverageGap(health, [record("2026-02-01")], "2026-02-01"),
    { first: "2026-02-01", count: 1, kind: "start" });
  assert.deepEqual(coverageGap(health, [record("2024-01-31"), record("2024-03-01")], "2024-03-01"),
    { first: "2024-01-31", count: 2, kind: "between" });
  for (const source of ["Apple Health", "Takeout"] as const) {
    assert.equal(coverageGap(source, partial, today), undefined, source);
  }
});

test("no prompt for empty, complete, early-year, trailing or partial-month gaps", () => {
  for (const days of [
    [], span("2026-01-01", 347), [record("2026-01-31")],
    [record("2026-01-01"), record("2026-02-28")],
    [record("2025-09-02"), record("2026-12-14"), record("2027-03-01")],
    [record("2026-01-31"), { date: "2026-02-01", steps: 0 },
      { date: "2026-03-30", steps: 0, missingSteps: true, minutes: 15 }, record("2026-04-01")],
  ]) assert.equal(coverageGap(health, days, today), undefined);
  assert.equal(coverageGap(health, [record("2026-01-21"), record("2026-03-01")], "2026-01-21"), undefined);
});

test("merge uses whole days, never overwrites genuine zeros, and ignores duplicates and dates outside year to date", () => {
  const google = [{ date: "2026-05-01", steps: 0 }, record("2026-05-03")];
  const extra = ["2025-12-31", "2026-01-01", "2026-05-01", "2026-05-02", "2026-05-02",
    "2026-02-30", today, "2026-12-14", "2027-01-01"].map(record);
  const merged = mergeFitDays(google, extra, today)!;
  assert.deepEqual(merged, [extra[1], google[0], extra[3], google[1], extra[6]]);
  assert.equal(merged[1], google[0]);
  assert.equal(mergeFitDays(merged, extra, today), undefined);
  assert.equal(google.length, 2);
});

function zip(files: Record<string, string>) {
  const bytes = zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)])));
  return new File([new Uint8Array(bytes)], "takeout.ZIP");
}

const csvPath = "Takeout/Fit/Daily activity metrics/Daily activity metrics.csv";
const archive = zip({
  [csvPath]: "Date,Step count\n2025-12-31,5\n2026-01-01,42\n2026-09-22,9999\n2026-12-14,7",
  "Takeout/Fit/All Sessions/run.json": JSON.stringify(["2026-01-01", "2026-09-22"].map(date => ({
    startTime: `${date}T09:00:00Z`, duration: "600s", fitnessActivity: "running",
  }))),
  "Takeout/Fit/Activities/run.tcx": `<Activity Sport="Running">
    <Lap StartTime="2026-01-01T09:00:00Z"><TotalTimeSeconds>600</TotalTimeSeconds></Lap></Activity>`,
});

test("real ZIP reader deduplicates Fit workouts and preserves the entire Google record on overlap", async () => {
  const signal = new AbortController().signal;
  const date = partial[0].date;
  const google = [{ ...partial[0], workouts: [{ date, type: "Walking", minutes: 15 }] }, ...partial.slice(1)];
  const merged = await recoverFitZip(google, archive, signal, today);
  assert.ok(merged);
  assert.deepEqual(merged.slice(1), google);
  assert.equal(merged.length, 84);
  const recap = summarize(merged, { from: "2026-01-01", to: today })!;
  assert.equal(recap.total, 8342);
  assert.deepEqual(recap.workouts.map(w => w.type), ["Running", "Walking"]);
  assert.equal(await recoverFitZip(merged, archive, signal, today), undefined);
  assert.equal(coverageGap(health, merged, today)?.kind, "between");
  const complete = mergeFitDays(merged, span("2026-01-01", 347), today)!;
  assert.equal(coverageGap(health, complete, today), undefined);
});

test("failure, unsupported files, cancellation and no matches never alter the Google days", async () => {
  const original = structuredClone(partial);
  const controller = new AbortController();
  const recover = (file: File) => recoverFitZip(partial, file, controller.signal, today);
  for (const file of [new File(["junk"], "bad.zip"), new File(["Date,Step count\n2026-01-01,10"], "fit.csv"),
    zip({ "apple_health_export/export.xml": "<HealthData/>" }), zip({ [csvPath]: "bad,header" })]) {
    await assert.rejects(recover(file));
  }
  assert.equal(await recover(zip({ [csvPath]: "Date,Step count\n2025-02-01,12\n2026-10-30,42" })), undefined);
  const pending = recover(archive);
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.deepEqual(partial, original);
});

test("older abort signals still allow local recovery and stop cancelled reads", async () => {
  const controller = new AbortController();
  Object.defineProperty(controller.signal, "throwIfAborted", { value: undefined });
  const merged = await recoverFitZip(partial, archive, controller.signal, today);
  assert.equal(merged?.[0].steps, 42);
  controller.abort();
  await assert.rejects(readFitZip(archive, controller.signal), { name: "AbortError" });
});

test("file access and oversized entries remain distinct from invalid archives and empty summaries", async () => {
  const signal = new AbortController().signal;
  const denied = zip({ [csvPath]: "Date,Step count\n2026-01-01,7" });
  denied.slice = () => { throw new DOMException("private path", "NotReadableError"); };
  await assert.rejects(readFitZip(denied, signal), e => e instanceof FileAccessError && !e.message.includes("private"));
  const tooBig = zip({ [csvPath]: "Date,Step count\n2026-01-01,7", "Fit/Sessions/item.json": " ".repeat(csvLimit + 1) });
  await assert.rejects(readFitZip(tooBig, signal), FitEntryTooLarge);
  assert.deepEqual(await readFitZip(zip({ [csvPath]: "Date,Step count\n" }), signal), []);
});

test("the guide and FAQ distinguish product selection from data within Fit", () => {
  const deselectAll: Record<string, string> = {
    en: "Deselect all", cs: "Zrušit výběr všech", nl: "Alles deselecteren", fr: "Tout désélectionner",
    de: "Auswahl aufheben", it: "Deseleziona tutto", ja: "選択をすべて解除", ko: "모두 선택 해제",
    pt: "Desmarcar tudo", ru: "Отменить выбор", es: "Desmarcar todo",
  };
  for (const locale of Object.keys(languages)) {
    const { create } = recoveryCopy(locale);
    assert.ok(create.includes(deselectAll[locale]), locale);
    assert.ok(faq(locale).fit[1].includes(create), locale);
    assert.match(create, /Fit.*→.*ZIP/, locale);
  }
  assert.match(recoveryCopy("en").create,
    /only Fit.*other products.*Deselect all.*select Fit.*Leave all Fit data included.*Next step → Create export/);
});

test("all guide translations show the real date, count, standard Takeout link, local ZIP input and optional exit", () => {
  const gap = coverageGap(health, partial, today)!;
  for (const locale of Object.keys(languages)) {
    const guide = recoveryCopy(locale);
    const html = renderToStaticMarkup(createElement(FitRecovery, {
      days: partial, gap, locale, remember: true, onRemember() {}, onMerge: () => true, onContinue() {},
    }));
    const date = new Date(gap.first).toLocaleDateString(locale, { month: "long", day: "numeric", timeZone: "UTC" });
    for (const text of [date, guide.create, guide.export, guide.importZip, guide.continue("83"), guide.policy, copy(locale).local]) {
      assert.ok(html.includes(text), `${locale}: ${text}`);
    }
    assert.ok(faq(locale).gaps[1].includes(guide.title), locale);
    for (const key of ["access", "invalid", "oversized", "unchanged", "mergeFailed"] as const) {
      assert.ok(guide[key].trim());
      if (locale !== "en") assert.notEqual(guide[key], recoveryCopy("en")[key]);
    }
    assert.match(html, /href="https:\/\/takeout\.google\.com\/" target="_blank" rel="noopener noreferrer"/);
    assert.match(html, /type="checkbox".*checked="".*Google Health.*Takeout.*type="file"/);
    assert.ok(html.includes(privacyCopy(locale).combined) && html.includes(copy(locale).sessionInfo), locale);
    assert.match(html, /<input[^>]*type="file"[^>]*accept="\.zip"/);
    assert.doesNotMatch(html, /\{date\}|\/api\/google|<form/);
    if (locale === "en") assert.match(html, /September 22.*Continue with 83 recorded days/);
  }
  assert.equal(recoveryCopy("en").continue("1"), "Continue with 1 recorded day");
});
