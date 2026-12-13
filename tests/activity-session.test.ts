import test from "node:test";
import assert from "node:assert/strict";
import { createActivitySession } from "../lib/activity-session";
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
    reload().save({...account,source,days,invite:"omit"});
    assert.equal([...data.values()].join("").includes("omit"),false);
    assert.deepEqual(reload().restore(url()), {
      activity: {source,days:account.days}, tab:"workouts", invite:undefined, callback:false,
    });
    reload().selectTab("matchups");
    assert.equal(reload().restore(url()).tab,"matchups");
    reload().clear();
    assert.equal(reload().restore(url()).activity,undefined);
    assert.deepEqual([...data],[["unrelated","keep"]]);
  }
});

test("shortcuts and invitations override the remembered tab without replacing activity", () => {
  const {reload} = tabStorage();
  reload().save(account);
  assert.equal(reload().restore(url("?view=overview")).tab,"overview");
  const entry = reload().restore(url("?view=workouts&invite=sample"));
  assert.equal(entry.tab,"matchups");
  assert.equal(entry.invite,"sample");
  assert.deepEqual(entry.activity?.days,account.days);
  assert.equal(reload().restore(url()).invite,undefined);
});

test("retired shortcuts and saved tabs fall back to Overview without losing activity", () => {
  const {data,reload} = tabStorage();
  assert.equal(reload().restore(url("?view=goals")).tab,"overview");
  for (const shortcut of ["?view=goals",""]) {
    reload().save(account);
    if (!shortcut) data.set("fit-tab","goals");
    const entry = reload().restore(url(shortcut));
    assert.equal(entry.tab,"overview");
    assert.deepEqual(entry.activity,{source:account.source,days:account.days});
    assert.equal(data.get("fit-tab"),"overview");
  }
  assert.equal(reload().restore(url("?view=goals&invite=sample")).tab,"matchups");
  data.set("fit-destination","goals");
  assert.equal(reload().restore(url("#connected")).tab,"overview");
});

test("a new Google connection drops the old activity and consumes its return destination once", () => {
  const {reload,data} = tabStorage();
  reload().save(account);
  reload().beginGoogle("matchups","sample");
  assert.equal(reload().restore(url()).activity,undefined);
  assert.deepEqual(reload().restore(url("#connected")), {
    callback:true, invite:"sample", tab:"matchups", activity:undefined,
  });
  assert.equal(data.size,0);
  reload().beginGoogle("workouts");
  assert.equal(reload().restore(url("#connected")).tab,"workouts");
  for (const hash of ["#connected","#error=permission"]) {
    reload().save(account);
    const entry = reload().restore(url(hash));
    assert.ok(entry.callback);
    assert.equal(entry.activity,undefined);
    assert.equal(reload().restore(url()).activity,undefined);
  }
});

test("empty dashboards, demo and malformed snapshots cannot populate the dashboard", () => {
  const {reload,data} = tabStorage();
  reload().save({...account,source:"Local",days:[]});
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
