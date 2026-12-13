import test from "node:test";
import assert from "node:assert/strict";
import { createActivitySession, savedActivityKey } from "../lib/activity-session";
import { coverageGap, mergeFitDays } from "../lib/fit-recovery";
import { refreshedActivity } from "../lib/google-refresh";
import type { Account } from "../app/Dashboard";

const url = (suffix = "") => new URL(`https://example.test/${suffix}`);
const date = "2026-01-01";
const account: Account = {
  source: "Google Health", tab: "workouts",
  days: [
    { date, steps: 0, missingSteps: true, minutes: 32.5, kcal: 240, meters: 4450,
      workouts: [{ date, type: "Running", time: "08:25", minutes: 29, steps: 4700, meters: 4400 }] },
    { date: "2026-01-02", steps: 5234 },
  ],
};

function tabStorage() {
  const data = new Map<string,string>();
  const store = {
    getItem: (key: string) => data.get(key) ?? null,
    removeItem: (key: string) => data.delete(key),
    setItem: (key: string, value: string) => data.set(key,value),
  };
  return {data, store, reload: () => createActivitySession(() => store)};
}

test("reload restores only imported activity and the current dashboard tab until Exit", () => {
  for (const source of ["Google Health","Takeout","Apple Health"] as const) {
    const {data,reload} = tabStorage();
    data.set("unrelated","keep");
    const days = account.days.map(day => ({...day, privateNote: "omit"}));
    reload().save({...account,source,days});
    assert.equal([...data.values()].join("").includes("omit"),false);
    assert.deepEqual(reload().restore(url()), {
      activity: {source,days:account.days}, tab:"workouts", callback:false, remembered:false,
    });
    reload().selectTab("overview");
    assert.equal(reload().restore(url()).tab,"overview");
    reload().clear();
    assert.equal(reload().restore(url()).activity,undefined);
    assert.deepEqual([...data],[["unrelated","keep"]]);
  }
});

test("dismissed Google recovery is resumable without another callback, and merged records refresh and clear together", () => {
  const {reload, data} = tabStorage();
  const today = "2026-03-15";
  const march = {date:today,steps:400};
  reload().beginGoogle("workouts");
  const callback = reload().restore(url("#connected"));
  assert.ok(callback.callback);
  reload().save({...account, days:[march], tab:callback.tab});
  // The URL no longer has the one-time callback after sign-in.
  const restored = reload().restore(url());
  assert.equal(restored.callback,false);
  assert.ok(restored.activity);
  assert.ok(coverageGap(restored.activity.source,restored.activity.days,today));
  const days = mergeFitDays(restored.activity.days,[...account.days, {date:"2026-02-01",steps:30}],today);
  assert.ok(days);
  reload().save({...restored.activity,tab:restored.tab,days});
  const merged = reload().restore(url());
  assert.deepEqual(merged.activity,{source:"Google Health",days});
  assert.equal(merged.tab,"workouts");
  assert.equal(merged.callback,false);
  assert.equal(coverageGap(merged.activity.source,merged.activity.days,today),undefined);
  reload().clear();
  assert.equal(data.size,0);
});

test("valid shortcuts take precedence and retired invitation links have no effect", () => {
  const {reload} = tabStorage();
  assert.deepEqual(reload().restore(url("?invite=sample")), {
    callback:false, tab:"overview", activity:undefined, remembered:false,
  });
  reload().save(account);
  assert.equal(reload().restore(url("?view=overview")).tab,"overview");
  const entry = reload().restore(url("?view=workouts&invite=sample"));
  assert.equal(entry.tab,"workouts");
  assert.deepEqual(entry.activity?.days,account.days);
  assert.deepEqual(reload().restore(url("?invite=sample")),entry);
});

test("retired shortcuts and tab-only sessions fall back to My Fit Wrapped without losing activity", () => {
  const {data,reload} = tabStorage();
  data.set("unrelated","keep");
  for (const retired of ["goals","matchups"]) {
    for (const shortcut of [`?view=${retired}&invite=sample`,""]) {
      reload().save(account);
      if (!shortcut) data.set("fit-tab",retired);
      const entry = reload().restore(url(shortcut));
      assert.equal(entry.tab,"overview");
      assert.deepEqual(entry.activity,{source:account.source,days:account.days});
      assert.equal(data.get("fit-tab"),"overview");
      assert.equal(data.get("unrelated"),"keep");
    }
  }
});

test("an incomplete account restore leaves the previous device copy isolated and intact", () => {
  const tab = tabStorage(), device = tabStorage();
  const session = () => createActivitySession(() => tab.store, () => device.store);
  session().save({ ...account, source: "Google Health + Takeout" });
  const saved = device.data.get(savedActivityKey);
  const login = session();
  login.restore(url("#connected"));
  const fresh = { ...account, days: [{ date, steps: 81 }] };
  assert.equal(login.save(fresh, false, "google"), "tab");
  assert.deepEqual(session().restore(url()).activity?.days, fresh.days);
  assert.ok(saved);
  assert.equal(device.data.get(savedActivityKey), saved);
});

test("a Google redirect preserves the previous tab and consumes its return destination once", () => {
  const {reload,data} = tabStorage();
  reload().save(account);
  const previous = reload().restore(url()).activity;
  reload().beginGoogle("workouts");
  assert.deepEqual(reload().restore(url()).activity,previous);
  assert.deepEqual(reload().restore(url("#connected")), {
    callback:true, tab:"workouts", activity:previous, remembered:false,
  });
  assert.equal(data.has("fit-destination"),false);
  data.set("fit-destination","matchups");
  data.set("fit-invite","sample");
  assert.equal(reload().restore(url("#connected")).tab,"overview");
  assert.equal(data.has("fit-invite"),false);
  for (const hash of ["#connected","#error=permission"]) {
    reload().save(account);
    const entry = reload().restore(url(hash));
    assert.ok(entry.callback);
    assert.deepEqual(entry.activity,previous);
    assert.deepEqual(reload().restore(url()).activity,previous);
  }
});

test("empty dashboards, demo and malformed snapshots cannot populate the dashboard", () => {
  const {reload,data} = tabStorage();
  reload().save({...account,days:[]});
  reload().save({...account,source:"Demo"} as unknown as Account);
  assert.equal(data.size,0);
  for (const invalid of [
    "{", "null", JSON.stringify({...account,source:"Demo"}), JSON.stringify({...account,days:[]}),
    ...[null, {date,steps:-1}, {date:"2026-02-30",steps:1}, {date,steps:1,meters:"15"},
      {date,steps:1,workouts:[{date,type:"Running",minutes:null}]}]
      .map(day => JSON.stringify({...account,days:[day]})),
  ]) {
    data.set("fit-activity-v1",invalid);
    assert.equal(reload().restore(url()).activity,undefined);
    assert.equal(data.size,0);
  }
});

test("blocked storage preserves deep links and failed writes never restore an older account", () => {
  const blocked = createActivitySession(() => { throw new Error("blocked"); });
  blocked.save(account);
  blocked.selectTab("overview");
  blocked.clear();
  assert.equal(blocked.restore(url("?view=workouts")).tab,"workouts");
  assert.ok(blocked.restore(url("#connected")).callback);
  const {reload,store} = tabStorage();
  reload().save(account);
  store.setItem = () => { throw new Error("full"); };
  reload().save({...account,days:[{date,steps:1}]});
  assert.equal(reload().restore(url()).activity,undefined);
});

function browser() {
  const device = tabStorage();
  function open(tab = tabStorage()) {
    return createActivitySession(() => tab.store, () => device.store);
  }
  return {device,open};
}

const file: Account = {...account,source:"Takeout"};

test("file imports reopen in a fresh tab without duplicating activity or persisting private extras", () => {
  for (const source of ["Takeout","Apple Health"] as const) {
    const {device,open} = browser();
    const tab = tabStorage();
    const days = file.days.map(day => ({...day, token:"omit", photo:"omit"}));
    assert.equal(open(tab).save({...file,source,days}),"saved");
    assert.deepEqual([...tab.data],[["fit-tab","workouts"]]);
    assert.deepEqual(JSON.parse(device.data.get(savedActivityKey)!),{source,days:file.days});
    assert.equal(open(tab).restore(url()).tab,"workouts");
    const entry = open().restore(url());
    assert.equal(entry.remembered,true);
    assert.equal(entry.tab,"overview");
    assert.deepEqual(entry.activity,{source,days:file.days});
    const snapshot = device.data.get(savedActivityKey);
    tab.data.set("fit-tab","matchups");
    assert.deepEqual(open(tab).restore(url()),entry);
    assert.equal(tab.data.get("fit-tab"),"overview");
    assert.equal(device.data.get(savedActivityKey),snapshot);
    assert.equal(browser().open().restore(url()).activity,undefined);
  }
});

test("only an explicit save upgrades a legacy file tab; successful opt-out replaces the saved recap", () => {
  const {device,open} = browser();
  const tab = tabStorage();
  tab.reload().save(file);
  const session = open(tab);
  const legacy = session.restore(url());
  assert.equal(legacy.remembered,false);
  assert.deepEqual(legacy.activity?.days,file.days);
  assert.equal(device.data.size,0);
  assert.equal(open().restore(url()).activity,undefined);
  assert.equal(session.save({...legacy.activity!,tab:legacy.tab},true),"saved");
  assert.equal(open().restore(url()).remembered,true);
  assert.equal(session.save({...file,source:"Apple Health"},false),"tab");
  assert.equal(open(tab).restore(url()).activity?.source,"Apple Health");
  assert.equal(open().restore(url()).activity,undefined);
});

test("a restored tab can clear all saved copies; stale tabs cannot delete a later replacement", () => {
  const {device,open} = browser();
  const original = tabStorage();
  device.data.set("fit-lang","cs");
  const first = open(original);
  first.save(file);
  const restored = open();
  restored.restore(url());
  assert.ok(first.isCurrent());
  assert.ok(restored.clear());
  assert.equal(first.isCurrent(),false);
  assert.equal(first.save(file),undefined);
  assert.equal(open(original).restore(url()).activity,undefined);
  assert.equal(open().restore(url()).activity,undefined);
  assert.deepEqual([...device.data],[["fit-lang","cs"]]);
  open().save({...file,source:"Apple Health"});
  assert.equal(first.save(file,false),undefined);
  first.clear();
  assert.equal(open().restore(url()).activity?.source,"Apple Health");
});

test("Google-only stays tab-scoped; recovery persists the combined snapshot without carrying it into another account", () => {
  const {device,open} = browser();
  const session = open();
  const march = {date:"2026-03-15",steps:7};
  assert.equal(session.save({...account,days:[march]}),"tab");
  assert.equal(device.data.size,0);
  const days = mergeFitDays([march],file.days,march.date)!;
  const merged: Account = {...account,source:"Google Health + Takeout",days};
  assert.equal(session.save(merged),"saved");
  const entry = open().restore(url());
  assert.deepEqual(entry.activity,{source:merged.source,days:[...file.days,march]});
  assert.ok(coverageGap(entry.activity!.source,days,march.date));
  assert.equal(mergeFitDays(days,file.days,march.date),undefined);
  session.beginGoogle("overview");
  assert.deepEqual(session.restore(url("#error=permission")).activity,entry.activity);
  assert.deepEqual(open().restore(url()).activity,entry.activity);
  session.beginGoogle("overview");
  assert.deepEqual(session.restore(url("#connected")).activity,entry.activity);
  const next = [{date,steps:123}];
  assert.equal(session.save({...account,days:next},false,"refresh"),"tab");
  assert.deepEqual(session.restore(url()).activity,{source:account.source,days:next});
  assert.equal(open().restore(url()).activity,undefined);
  assert.equal(session.save(merged,false),"tab");
  assert.deepEqual(session.restore(url()).activity,entry.activity);
  assert.equal(open().restore(url()).activity,undefined);
});

test("refresh retains only verified local Takeout dates, never stale Google or account records", () => {
  const profile = "A".repeat(43);
  const google = {profile, fetchedAt: Date.UTC(2026,0,10), localDates:[date,"2026-01-02"]};
  const combined: Account = {...account,source:"Google Health + Takeout",google,
    days:[...account.days,{date:"2026-01-03",steps:12},{date:"2026-01-04",steps:13}]};
  const next = {profile, fetchedAt:Date.UTC(2026,0,12),localDates:[]};
  const fresh = [{date:"2026-01-02",steps:0},{date:"2026-01-11",steps:24}];
  const {open} = browser();
  open().save(combined);
  const previous = open().restore(url("#connected")).activity!;
  const refreshed = refreshedActivity(previous,fresh,next,false,"2026-01-12");
  assert.equal(refreshed.replace,false);
  assert.deepEqual(refreshed.activity,{source:combined.source,days:[account.days[0],...fresh],
    google:{...next,localDates:[date]}});
  for (const profile of [undefined,"B".repeat(43)]) {
    const result = refreshedActivity(previous,fresh,{...next,profile},false,"2026-01-12");
    assert.equal(result.replace,true);
    assert.deepEqual(result.activity.days,fresh);
  }
  assert.ok(refreshedActivity({...previous,google:undefined},fresh,next,false,"2026-01-12").replace);
  assert.ok(refreshedActivity(previous,fresh,next,false,"2027-01-12").replace);
});

test("failed refresh writes preserve the only copy; tab-only refreshes stay private", () => {
  for (const remember of [false,true]) {
    const {open,device} = browser();
    const tab = tabStorage();
    const session = open(tab);
    const combined: Account = {...account,source:"Google Health + Takeout"};
    session.save(combined,remember);
    const prior = session.restore(url());
    const next = {...combined,days:[{date,steps:123}]};
    const store = remember ? device.store : tab.store;
    const set = store.setItem;
    store.setItem = () => { throw new Error("full"); };
    assert.equal(session.save(next,true,"refresh"),undefined);
    assert.deepEqual(open(tab).restore(url()),prior);
    store.setItem = set;
    assert.equal(session.save(next,true,"refresh"),remember ? "saved" : "tab");
    assert.equal(device.data.has(savedActivityKey),remember);
    assert.deepEqual(open(tab).restore(url()).activity?.days,next.days);
  }
});

test("rejected replacements leave valid imports alone, corrupt and non-file durable snapshots are discarded", () => {
  const {device,open} = browser();
  const session = open();
  session.save(file);
  for (const invalid of [{...file,days:[]},{...file,days:[{date,steps:-1}]},{...file,source:"Demo"}, {...file,source:"Local"}]) {
    assert.equal(session.save(invalid as Account),undefined);
    assert.deepEqual(open().restore(url()).activity?.days,file.days);
  }
  for (const raw of ["{","null",JSON.stringify(account),JSON.stringify({...file,source:"Demo"}),
    JSON.stringify({...file,days:[{date,steps:1,workouts:[{date,type:"Run",minutes:null}]}]})]) {
    device.data.set(savedActivityKey,raw);
    assert.equal(open().restore(url()).activity,undefined);
    assert.equal(device.data.has(savedActivityKey),false);
  }
});

test("blocked stores are independent, and quota failures fall back without reviving stale records", () => {
  const {device,open} = browser();
  const blocked = () => { throw new Error("blocked"); };
  const tab = tabStorage();
  const privateTab = createActivitySession(() => tab.store,blocked);
  assert.equal(privateTab.save(file),"fallback");
  assert.deepEqual(privateTab.restore(url()).activity?.days,file.days);
  const noSession = createActivitySession(blocked,() => device.store);
  assert.equal(noSession.save(file),"saved");
  assert.deepEqual(noSession.restore(url()).activity?.days,file.days);
  device.store.setItem = blocked;
  const replacement = [{date,steps:812}];
  assert.equal(open(tab).save({...file,days:replacement}),"fallback");
  assert.equal(open().restore(url()).activity,undefined);
  assert.deepEqual(open(tab).restore(url()).activity?.days,replacement);
  tab.store.setItem = blocked;
  assert.equal(open(tab).save(file),"memory");
  assert.equal(open(tab).restore(url()).activity,undefined);
  assert.equal(createActivitySession(blocked,blocked).save(file),"memory");
});

test("failed removal is reported when forgetting or opting out of a saved import", () => {
  const {device,open} = browser();
  const session = open();
  session.save(file);
  device.store.removeItem = () => { throw new Error("read-only"); };
  assert.equal(session.clear(),false);
  assert.ok(session.restore(url()).remembered);
  assert.equal(session.save({...file,source:"Apple Health"},false),"tab");
  assert.ok(session.removalFailed);
  assert.equal(session.clear(),false);
});
