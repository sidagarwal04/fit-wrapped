// Run against npm run dev, or pass http://127.0.0.1:39142 for a local production build:
// npm exec --yes --package=playwright@1.66.0 -- sh -c 'NODE_PATH="${PATH%%:*}/.." node --import tsx tests/faq-hydration.cjs'
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { copy, languages } = require("../lib/copy");
const { faq } = require("../lib/faq");

const origin = process.argv[2] ?? "http://localhost:3000";
assert.match(origin, /^http:\/\/(?:localhost|127\.0\.0\.1):\d+$/);

async function check(browser, path) {
  const page = await browser.newPage({ locale:"en-US" });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error" && /hydrat|#418\b/i.test(message.text())) errors.push(message.text());
  });
  // Pause client scripts so we can compare the browser-parsed SSR nodes by identity.
  const scripts = Promise.withResolvers();
  await page.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/api/google" && request.method() === "POST")
      return route.fulfill({ json: { error:"empty" } });
    if (url.pathname.startsWith("/api/")) return route.abort();
    if (request.resourceType() === "script") await scripts.promise;
    return route.continue();
  });
  await page.goto(origin + path, { waitUntil:"commit" });
  await page.locator("footer").waitFor({ state:"attached" });
  const session = page.locator("#faq details").filter({ hasText:faq("en").session[0] });
  const [, refresh] = await session.locator("p").elementHandles();
  scripts.resolve();
  assert.ok(refresh && (await refresh.textContent()).includes(copy("en").refreshHelp), "Missing SSR refresh guidance");
  await page.waitForLoadState("load");
  // The mocked callback leaves the landing page mounted. Both dialogs require React.
  if (path === "/") await page.getByRole("button", { name:copy("en").how }).click();
  else await page.locator("dialog [role=alert]").waitFor();
  await page.locator("dialog[open]").waitFor();
  assert.deepEqual(errors, [], path);
  assert.ok(await refresh.evaluate(node => node.isConnected), `${path}: React replaced the SSR FAQ`);
  await page.keyboard.press("Escape");
  await session.locator("summary").click();
  for (const locale of Object.keys(languages)) {
    await page.getByLabel("Language").selectOption(locale);
    await page.waitForFunction(lang => document.documentElement.lang === lang, locale);
    const answer = page.locator("#faq details[open]").filter({ hasText:faq(locale).session[0] });
    const help = await answer.locator("p").nth(1).textContent();
    assert.equal(help, `${copy(locale).refresh} ${copy(locale).refreshHelp}`, locale);
    const link = faq(locale).gaps[2];
    assert.equal(await page.locator("#faq a").filter({ hasText:link.label }).getAttribute("href"), link.href);
  }
  await page.close();
  console.log(`passed: ${path} hydrated and retained localized FAQ disclosures`);
}

(async () => {
  const browser = await chromium.launch({ channel:"chrome" });
  try {
    await check(browser, "/");
    await check(browser, "/#connected");
  } finally {
    await browser.close();
  }
})();
