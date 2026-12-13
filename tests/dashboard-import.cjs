// Optional DOM integration check, no Next server or Google account:
// npm exec --package=jsdom@26.1.0 -- sh -c 'NODE_PATH="${PATH%%:*}/.." node --import tsx --test tests/dashboard-import.cjs'
const assert = require("node:assert/strict");
const test = require("node:test");
const { JSDOM } = require("jsdom");
const { strToU8, zipSync } = require("fflate");
const { window } = new JSDOM('<div id="root"></div>', { url: "https://example.test/" });
Object.assign(global, { window, document:window.document, location:window.location, history:window.history,
  localStorage:window.localStorage, sessionStorage:window.sessionStorage, IS_REACT_ACT_ENVIRONMENT:true });
window.scrollTo = () => {};
window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
window.HTMLDialogElement.prototype.close = function () { this.open = false; };
document.fonts = { ready:new Promise(() => {}) };
require.extensions[".css"] = () => {};
const { act, createElement } = require("react");
const { createRoot } = require("react-dom/client");
const Home = require("../app/Home").default;
const { savedActivityKey } = require("../lib/activity-session");
const { copy } = require("../lib/copy");
const t = copy("en");
const $ = selector => document.querySelector(selector);
const menu = () => [...document.querySelectorAll("[role=menuitem]")].map(b => b.textContent);
const click = selector => act(async () => $(selector).click());
async function option(label) {
  await click('[aria-haspopup="menu"]');
  const button = [...document.querySelectorAll("[role=menuitem]")].find(b => b.textContent === label);
  assert.ok(button, label);
  await act(async () => button.click());
}
async function choose(file) {
  const input = $('dialog input[type=file]');
  Object.defineProperty(input, "files", { configurable:true, value:file ? [file] : [] });
  await act(async () => { input.dispatchEvent(new window.Event("change", { bubbles:true })); });
}
function zip(path, content) {
  return new File([zipSync({ [path]:strToU8(content) })], "export.zip");
}
const csv = "Date,Step count\n2026-01-01,30";
const fit = zip("Takeout/Fit/Daily activity metrics.csv",csv);
const xml = '<HealthData><Record type="HKQuantityTypeIdentifierStepCount" value="99" startDate="2026-01-01 01:01:00 +0000"/></HealthData>';
const apple = zip("apple_health_export/export.xml",xml);
const tab = () => JSON.parse(sessionStorage.getItem("fit-activity-v1"));
const saved = () => JSON.parse(localStorage.getItem(savedActivityKey));
const mount = async () => {
  const root = createRoot($("#root"));
  await act(async () => root.render(createElement(Home,{configured:true,syncEnabled:true})));
  return () => act(async () => root.unmount());
};

test.beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem("fit-lang","en");
  history.replaceState(null,"","/");
  global.fetch = async () => { throw new Error("Unexpected request"); };
});

test("Apple rejection and cancellation preserve Google activity, personalization and sync until confirmed", async () => {
  history.replaceState(null,"","/#connected");
  const requests = [];
  const days = [{date:"2026-01-01",steps:7}];
  global.fetch = async (url, options) => {
    requests.push([url,options.method,options.body]);
    return Response.json({days,sync:{ticket:"synthetic",tag:"synthetic",hasHistory:true}});
  };
  const unmount = await mount();
  const before = {source:"Google Health",days};
  assert.deepEqual(tab(),before);
  assert.ok(!menu().includes(t.connect) && !menu().includes(t.reconnect));
  await act(async () => {
    const input = $("#wrap-name");
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,"value").set.call(input,"Sample");
    input.dispatchEvent(new window.Event("input",{bubbles:true}));
  });
  await option(t.importApple);
  assert.equal($("dialog h2").textContent,t.importApple);
  await choose();
  assert.equal($("dialog [role=alert]"),null);
  for (const file of [fit,new File([csv],"fit.csv"),new File(["<HealthData></HealthData>"],"export.xml")]) {
    await choose(file);
    assert.equal($("dialog [role=alert]").textContent,t.invalidApple);
    assert.deepEqual(tab(),before);
  }
  await click("dialog input[type=checkbox]");
  await choose(apple);
  assert.ok($("#replace-activity").textContent.includes(t.endSync));
  await click("dialog .secondary");
  assert.equal($("#wrap-name").value,"Sample");
  assert.deepEqual(tab(),before);
  assert.equal(saved(),null);
  assert.equal(requests.length,1);
  await option(t.importApple);
  assert.ok($("dialog input[type=checkbox]").checked);
  await choose(new File([xml],"export.xml"));
  assert.deepEqual(tab(),before);
  await click("dialog .primary");
  assert.equal(tab(),null);
  assert.deepEqual(saved(),{source:"Apple Health",days:[{date:"2026-01-01",steps:99}]});
  assert.equal($("#wrap-name").value,"");
  assert.deepEqual(menu(),[t.importApple,t.connect,t.privacy]);
  assert.deepEqual(requests,[["/api/google","POST",undefined],["/api/google","PATCH",'{"action":"exit"}']]);
  await unmount();
});

test("a fresh Google read without sync is not a disconnect; reload or sync failure offers reconnect", async () => {
  for (const syncFailed of [false,true]) {
    history.replaceState(null,"","/#connected");
    global.fetch = async () => Response.json({days:[{date:"2026-01-01",steps:7}],syncFailed});
    const unmount = await mount();
    assert.equal(menu().includes(t.connect),false);
    assert.equal(menu().includes(t.reconnect),syncFailed);
    await unmount();
    const close = await mount();
    assert.equal(tab().source,"Google Health");
    assert.ok(menu().includes(t.reconnect));
    await close();
  }
});

test("a saved combined snapshot offers local recovery and reconnect, not a logged-in session", async () => {
  const requests = [];
  global.fetch = async url => { requests.push(url); throw new Error("Unexpected request"); };
  const combined = {source:"Google Health + Takeout",days:[{date:"2026-01-01",steps:12}]};
  localStorage.setItem(savedActivityKey,JSON.stringify(combined));
  const unmount = await mount();
  assert.deepEqual(menu(),[t.importApple,t.reconnect,"Add days from Google Fit",t.privacy]);
  await option(t.reconnect);
  assert.ok($('dialog a[href="/api/google?start"]'));
  assert.equal($("dialog .fit-import"),null);
  await click("dialog .fw-close");
  await option(t.importApple);
  await choose(apple);
  assert.ok(!$("#replace-activity").textContent.includes(t.endSync));
  await click("dialog .fw-close");
  assert.deepEqual(saved(),combined);
  assert.deepEqual(requests,[]);
  await unmount();
});

test("standalone Fit imports remain reachable from the homepage and unlinked setup", async () => {
  for (const hash of ["","#error=unlinked"]) {
    localStorage.clear();
    sessionStorage.clear();
    history.replaceState(null,"","/"+hash);
    const unmount = await mount();
    await click(hash ? "dialog .fit-import" : ".cta .action:not(.primary)");
    await choose(hash ? new File([csv],"fit.csv") : fit);
    assert.equal(saved().source,"Takeout");
    assert.deepEqual(menu(),[t.importApple,t.connect,t.privacy]);
    await unmount();
  }
});
