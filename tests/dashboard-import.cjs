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
const google = { profile:"A".repeat(43), fetchedAt:Date.UTC(2026,0,5,12) };
const recovery = "Add days from Google Fit";
const actions = [t.importApple,recovery];
const refresh = ".dashboard-refresh";
const trigger = '[aria-haspopup="menu"]';
const $ = selector => document.querySelector(selector);
const labelOf = b => b.getAttribute("aria-label");
const menu = () => [...document.querySelectorAll("[role=menuitem]")].map(labelOf);
const click = selector => act(async () => $(selector).click());
async function option(label) {
  await click(trigger);
  const button = [...document.querySelectorAll("[role=menuitem]")].find(b => labelOf(b) === label);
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
const mount = async (syncEnabled = true) => {
  const root = createRoot($("#root"));
  await act(async () => root.render(createElement(Home,{configured:true,syncEnabled})));
  return () => act(async () => root.unmount());
};

test.beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  localStorage.setItem("fit-lang","en");
  history.replaceState(null,"","/");
  global.fetch = async () => { throw new Error("Unexpected request"); };
});

test("dashboard dropdown manages focus independently of refresh and footer dialogs", async ctx => {
  history.replaceState(null,"","/#connected");
  global.fetch = async () => Response.json({days:[{date:"2026-01-01",steps:7}],google,
    sync:{ticket:"synthetic",tag:"synthetic",hasHistory:true}});
  ctx.after(await mount());
  assert.equal($(".topbar [aria-haspopup=menu]"),null);
  assert.equal($(".dash-controls > :first-child"),$(".dashboard-options"));
  assert.equal($(".dashboard-options + .period-switch"),$(".period-switch"));
  assert.deepEqual(menu(),actions);
  const press = key => act(async () => {
    document.activeElement.dispatchEvent(new window.KeyboardEvent("keydown",{key,bubbles:true}));
  });
  $(trigger).focus();
  await press("ArrowDown");
  assert.equal(labelOf(document.activeElement),t.importApple);
  await press("ArrowUp");
  assert.equal(labelOf(document.activeElement),recovery);
  await press("Escape");
  assert.equal(document.activeElement,$(trigger));
  assert.ok($("[role=menu]").hidden);
  await click(trigger);
  await act(async () => { $("h1").dispatchEvent(new window.Event("pointerdown",{bubbles:true})); });
  assert.ok($("[role=menu]").hidden);
  assert.deepEqual([...document.querySelectorAll("footer button")].map(b => b.textContent),[t.privacy,t.terms]);
  await click("footer button");
  assert.equal($("dialog h2").textContent,t.privacy);
  assert.ok($(".privacy-content [aria-describedby=clear-info]"));
  assert.equal($(".privacy-content details button").textContent,"Delete synced history");
  await click("dialog .fw-close");
  await click("footer button:last-child");
  assert.equal($("dialog h2").textContent,t.terms);
});

test("Apple rejection and cancellation preserve Google activity, personalization and sync until confirmed", async () => {
  history.replaceState(null,"","/#connected");
  const requests = [];
  const days = [{date:"2026-01-01",steps:7}];
  global.fetch = async (url, options) => {
    requests.push([url,options.method,options.body]);
    return Response.json({days,google,sync:{ticket:"synthetic",tag:"synthetic",hasHistory:true}});
  };
  const unmount = await mount();
  const before = {source:"Google Health",days,google:{...google,localDates:[]}};
  assert.deepEqual(tab(),before);
  assert.deepEqual(menu(),actions);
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
  assert.deepEqual(menu(),[t.importApple,t.connect]);
  assert.equal($(refresh),null);
  assert.deepEqual(requests,[["/api/google","POST",undefined],["/api/google","PATCH",'{"action":"exit"}']]);
  await unmount();
});

test("fresh and restored Google reads show refresh with the menu closed, including sync failures", async () => {
  for (const syncFailed of [false,true]) {
    sessionStorage.clear();
    history.replaceState(null,"","/#connected");
    global.fetch = async () => Response.json({days:[{date:"2026-01-01",steps:7}],syncFailed});
    const unmount = await mount();
    assert.deepEqual(menu(),actions);
    assert.equal(labelOf($(refresh)),t.refresh);
    assert.ok($(".dashboard-refresh small"));
    await unmount();
    const close = await mount();
    assert.equal(tab().source,"Google Health");
    assert.deepEqual(menu(),actions);
    assert.ok($(".dashboard-refresh small"));
    await close();
  }
});

test("a saved legacy snapshot offers refresh without inventing an update time", async () => {
  const requests = [];
  global.fetch = async url => { requests.push(url); throw new Error("Unexpected request"); };
  const combined = {source:"Google Health + Takeout",days:[{date:"2026-01-01",steps:12}]};
  localStorage.setItem(savedActivityKey,JSON.stringify(combined));
  const unmount = await mount();
  assert.deepEqual(menu(),actions);
  assert.equal($(".dashboard-refresh small"),null);
  await click(refresh);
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

async function startRefresh() {
  await click(refresh);
  const link = $('dialog a[href="/api/google?start"]');
  assert.ok(link);
  link.addEventListener("click", e => e.preventDefault(), {once:true});
  await act(async () => link.click());
}

test("refresh keeps local ZIP supplements and opt-out, reads only on sign-in", async ctx => {
  ctx.mock.timers.enable({apis:["Date"],now:google.fetchedAt});
  const timer = ctx.mock.method(window,"setInterval",() => 1);
  const twoDays = 2*24*3600*1000;
  const added = zip("Takeout/Fit/Daily activity metrics.csv",csv+"\n2026-01-02,40");
  for (const remember of [true,false]) {
    sessionStorage.clear();
    localStorage.removeItem(savedActivityKey);
    const snapshot = remember ? saved : tab;
    const requests = [];
    const first = {...google,fetchedAt:Date.now()};
    const steps = [{date:"2026-01-03",steps:7}];
    let result = {days:steps,google:first};
    global.fetch = async (url,options) => {
      requests.push([url,options.method,options.body]);
      return Response.json(result);
    };
    history.replaceState(null,"","/#connected");
    let unmount = await mount(false);
    assert.equal($(".dashboard-refresh small").textContent,"Last updated now");
    assert.equal($(refresh).getAttribute("aria-describedby"),$(".dashboard-refresh small").id);
    ctx.mock.timers.tick(twoDays);
    await act(async () => timer.mock.calls.at(-1).arguments[0]());
    assert.equal($(".dashboard-refresh small").textContent,"Last updated 2 days ago");
    await option(recovery);
    if (!remember) await click("dialog input[type=checkbox]");
    await choose(added);
    assert.deepEqual(snapshot().google,{...first,localDates:["2026-01-01","2026-01-02"]});
    await unmount();
    unmount = await mount(false);
    assert.deepEqual(menu(),actions);
    assert.equal($(".dashboard-refresh small").textContent,"Last updated 2 days ago");
    assert.equal(requests.length,1);
    await startRefresh();
    await unmount();
    result = {days:[{date:"2026-01-02",steps:0},{date:"2026-01-06",steps:90}],google:{...google,fetchedAt:Date.now()}};
    history.replaceState(null,"","/#connected");
    unmount = await mount(false);
    assert.deepEqual(snapshot().days,[{date:"2026-01-01",steps:30},...result.days]);
    assert.deepEqual(snapshot().google,{...result.google,localDates:["2026-01-01"]});
    assert.equal((remember ? tab : saved)(),null);
    assert.deepEqual(requests,Array(2).fill(["/api/google","POST",undefined]));
    assert.equal($(".dashboard-refresh small").textContent,"Last updated now");
    await unmount();
  }
});

test("a sync-enabled refresh re-reads account history, preserving unsynced ZIP dates without uploading", async ctx => {
  ctx.mock.timers.enable({apis:["Date"],now:google.fetchedAt});
  const local = {date:"2026-01-01",steps:31};
  const previous = {source:"Google Health + Takeout",days:[local,{date:"2026-01-02",steps:18}],
    google:{...google,localDates:[local.date]}};
  sessionStorage.setItem("fit-activity-v1",JSON.stringify(previous));
  const requests = [];
  const fresh = [{date:"2026-01-03",steps:44},{date:"2026-01-04",steps:12}];
  global.fetch = async (url,options) => {
    requests.push([url,options.method,options.body]);
    return Response.json({google,days:fresh,recovered:true,sync:{ticket:"synthetic",tag:"test",hasHistory:true}});
  };
  history.replaceState(null,"","/#connected");
  const unmount = await mount();
  assert.equal(saved(),null);
  assert.deepEqual(tab(),{...previous,days:[local,...fresh]});
  assert.deepEqual(requests,[["/api/google","POST",undefined]]);
  await unmount();
});

test("cancel, OAuth failure, failed sync and empty reads preserve the recap and timestamp", async () => {
  const before = {source:"Google Health",days:[{date:"2026-01-01",steps:7}],google:{...google,localDates:[]}};
  sessionStorage.setItem("fit-activity-v1",JSON.stringify(before));
  for (const result of [null,{error:"permission"},{days:[]},{days:before.days,syncFailed:true},
    {days:before.days,recovered:true,emptyHealth:true},"offline"]) {
    const close = await mount(false);
    await startRefresh();
    assert.deepEqual(tab(),before);
    await close();
    global.fetch = async () => {
      if (result === "offline") throw new Error("offline");
      return Response.json(result);
    };
    history.replaceState(null,"",result ? "/#connected" : "/#error=permission");
    const unmount = await mount(false);
    assert.equal($("dialog [role=alert]").textContent,t.refreshFailed);
    assert.deepEqual(tab(),before);
    assert.deepEqual(menu(),actions);
    await unmount();
  }
});

test("legacy and switched profiles require affirmative replacement and never carry over old days", async () => {
  for (const legacy of [true,false]) {
    sessionStorage.clear();
    const before = {source:"Google Health + Takeout",days:[{date:"2026-01-01",steps:7}]};
    if (!legacy) before.google = {...google,localDates:["2026-01-01"]};
    localStorage.setItem(savedActivityKey,JSON.stringify(before));
    const fresh = {google:{...google,profile:"B".repeat(43)},days:[{date:"2026-01-03",steps:13}]};
    global.fetch = async () => Response.json(fresh);
    for (const accept of [false,true]) {
      history.replaceState(null,"","/#connected");
      const unmount = await mount(false);
      assert.equal($("#replace-google").textContent,t.replaceGoogle);
      assert.deepEqual(saved(),before);
      await click(accept ? "dialog .primary" : "dialog .secondary");
      assert.deepEqual(saved(),accept ? null : before);
      if (accept) assert.deepEqual(tab().days,fresh.days);
      else assert.equal(tab(),null);
      await unmount();
    }
  }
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
    assert.deepEqual(menu(),[t.importApple,t.connect]);
    assert.equal($(refresh),null);
    await unmount();
  }
});
