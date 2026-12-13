// Optional production smoke test with Chrome, no Google account or real export required:
// npm run build && npm start -- -H 127.0.0.1 -p 39142
// npm exec --yes --package=playwright@1.66.0 -- sh -c 'NODE_PATH=$(dirname $(dirname $(command -v playwright))) node tests/recovery-ui.cjs'
const assert = require("node:assert/strict");
const { writeFile, unlink, utimes } = require("node:fs/promises");
const { randomBytes } = require("node:crypto");
const { chromium } = require("playwright");
const { zipSync, strToU8 } = require("fflate");

const origin = "http://127.0.0.1:39142";
const path = "Takeout/Fit/Daily activity metrics/Daily activity metrics.csv";
const date = "2026-09-22";
const health = { date, steps: 0, workouts: [{ date, type: "Walking", minutes: 4 }] };
const google = { profile: "A".repeat(43), fetchedAt: Date.parse("2026-12-11T12:00:00Z") };
const zip = files => Buffer.from(zipSync(Object.fromEntries(
  Object.entries(files).map(([name, text]) => [name, strToU8(text)]))));
const valid = zip({
  "Takeout/Fit/ignored.bin": randomBytes(65536),
  [path]: `Date,Step count\n2025-01-01,95\n2026-01-01,41\n${date},999`,
  "Takeout/Fit/All Sessions/session.json": JSON.stringify([
    { fitnessActivity: "ROWING_MACHINE", startTime: "2026-01-01T10:00:00Z", duration: "600s" },
    { activityType: 80, startTimeMillis: Date.UTC(2026, 0, 1, 9), activeTimeMillis: "60000" },
  ]),
  "Takeout/Fit/Activities/example_PT20M_Custom_workout.tcx":
    '<Activity Sport="Other"><Lap StartTime="2026-01-01T08:00:00Z"><TotalTimeSeconds>1200</TotalTimeSeconds></Lap></Activity>',
});
const files = {
  unsupported: zip({ "other/file.txt": "other" }),
  empty: zip({ [path]: "Date,Step count\n" }),
  duplicate: zip({ [path]: `Date,Step count\n${date},10\n2025-02-03,5` }),
  oversized: zip({ [path]: " ".repeat(8 * 1024 * 1024 + 1) }),
};
const recovered = "Added missing days from Google Fit";
const messages = {
  normal: recovered,
  unchecked: "This tab only",
  quota: "Couldn’t save for future visits.",
  memory: "Storage unavailable.",
  stale: recovered,
  legacy: recovered,
  declined: recovered,
  offline: "Account sync failed.",
  unsupported: "No readable Google Fit export",
  empty: "No new days found",
  duplicate: "No new days found",
  oversized: "exceeds the limit",
  access: "couldn’t access the file",
  merge: "couldn’t add its days",
};

async function run(browser, scenario, diskFile) {
  const page = await browser.newPage({ locale: "en-US",
    viewport: scenario === "normal" ? {width: 390, height: 844} : {width: 1200, height: 860} });
  page.setDefaultTimeout(5000);
  await page.clock.setFixedTime(new Date("2026-12-13T12:00:00Z"));
  const unexpected = [];
  const sync = scenario === "declined" || scenario === "offline"
    ? { ticket: "synthetic", tag: "test", hasHistory: false } : undefined;
  const uploads = [];
  page.on("pageerror", e => unexpected.push(e.name));
  await page.route("**/*", route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === origin) {
      if (url.pathname === "/api/google" && request.method() === "POST")
        return route.fulfill({ json: { days: [health], google, sync } });
      if (url.pathname === "/api/google" && request.method() === "PATCH" && scenario === "offline") {
        uploads.push(request.postDataJSON());
        return route.fulfill({ status: 503 });
      }
      if (request.method() === "GET" && !url.pathname.startsWith("/api/")) return route.continue();
    }
    unexpected.push(request.method());
    return route.abort();
  });
  await page.goto(origin + "/#connected");
  const dialog = page.getByRole("dialog");
  const remember = dialog.getByRole("checkbox", { name: sync ? /Upload missing/ : /Remember combined/ });
  await remember.waitFor();
  assert.equal(await remember.isChecked(), !sync);
  if (scenario === "offline") await remember.check();
  if (scenario === "unchecked") await remember.uncheck();
  if (scenario === "quota" || scenario === "memory") await page.evaluate(all => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (...args) {
      if (all || this === localStorage) throw new DOMException("full", "QuotaExceededError");
      return set.apply(this, args);
    };
  }, scenario === "memory");
  if (scenario === "stale") await page.route("**/_next/static/**/*.js*", route => route.abort());
  if (scenario === "legacy") await page.evaluate(() => { delete AbortSignal.prototype.throwIfAborted; });
  if (scenario === "access") await page.evaluate(() => {
    const read = Blob.prototype.arrayBuffer;
    Blob.prototype.arrayBuffer = () => {
      Blob.prototype.arrayBuffer = read;
      return Promise.reject(new DOMException("private path", "NotReadableError"));
    };
  });
  if (scenario === "merge") await page.evaluate(() => {
    const stringify = JSON.stringify;
    JSON.stringify = (value, ...rest) => {
      if (value?.source === "Google Health + Takeout") throw new Error("private path");
      return stringify(value, ...rest);
    };
  });
  async function choose() {
    const chooser = page.waitForEvent("filechooser");
    await dialog.getByRole("button", { name: "Import downloaded ZIP" }).click();
    await (await chooser).setFiles(scenario === "normal" ? diskFile :
      { name: "takeout-20260921T090000Z-001.ZIP", mimeType: "application/zip", buffer: files[scenario] ?? valid });
  }
  await choose();
  await dialog.locator("h2, [role=status], [role=alert]").filter({ hasText: messages[scenario] }).waitFor();
  assert.doesNotMatch(await dialog.innerText(), /private path|takeout-20260921/);
  const [saved, tab] = await page.evaluate(() => [
    JSON.parse(localStorage.getItem("fit-saved-activity-v1")),
    JSON.parse(sessionStorage.getItem("fit-activity-v1")),
  ]);
  if (files[scenario] || scenario === "access" || scenario === "merge") {
    assert.equal(saved, null);
    assert.deepEqual(tab, { source: "Google Health", days: [health], google:{...google, localDates:[]} });
    if (scenario === "access") {
      await choose();
      await dialog.getByText(recovered).waitFor();
    }
  } else if (scenario === "memory") {
    assert.equal(saved, null);
    assert.equal(tab, null);
    await dialog.getByText(recovered).waitFor();
  } else {
    assert.equal(!!saved, !sync && !["unchecked", "quota"].includes(scenario));
    if (saved) {
      assert.equal(await dialog.locator("small").count(), 0);
      await dialog.getByText("Recorded days: 2", { exact: true }).waitFor();
      await dialog.getByText("Close", { exact: true }).waitFor();
    }
    const result = saved ?? tab;
    assert.equal(result.source, "Google Health + Takeout");
    assert.deepEqual(result.google, {...google,localDates:["2026-01-01"]});
    assert.equal(result.days.length, 2);
    assert.deepEqual(result.days[1], health);
    assert.deepEqual(result.days[0].workouts.map(w => w.type), ["Custom Workout", "Strength", "Rowing Machine"]);
    if (scenario === "offline") {
      assert.equal(uploads.length, 1);
      assert.deepEqual(uploads[0].days.map(d => d.date), ["2026-01-01"]);
      assert.doesNotMatch(JSON.stringify(uploads), /Custom Workout|takeout-20260921/);
    }
  }
  assert.deepEqual(unexpected, []);
  await page.close();
  console.log("passed:", scenario);
}

(async () => {
  // Exercise Chrome's disk-backed File, including input reset, with an older export.
  const diskFile = `.next/takeout-20260921-synthetic-${process.pid}.ZIP`;
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    await writeFile(diskFile, valid, { flag: "wx" });
    try {
      const exported = new Date("2026-09-21T00:00Z");
      await utimes(diskFile, exported, exported);
      for (const scenario of Object.keys(messages)) await run(browser, scenario, diskFile);
    } finally {
      await unlink(diskFile);
    }
  } finally {
    await browser.close();
  }
})();
