import assert from "node:assert/strict";
import test from "node:test";
import { NextRequest } from "next/server";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import GoogleConnection from "../app/GoogleConnection";
import Privacy from "../app/Privacy";
import Faq from "../app/Faq";
import { returnCopy } from "../app/return-copy";
import { copy, languages } from "../lib/copy";
import { scope } from "../lib/health";
import { fresh, readReturn } from "../lib/return-client";
import { returnConfig } from "../lib/return-session";
import { POST as refresh, DELETE } from "../app/api/google/return/route";

const site = "https://fit-wrapped.netlify.app";
const env = {
  NODE_ENV:"production" as const, APP_ORIGIN:site, CONTEXT:"production",
  GOOGLE_CLIENT_ID:"synthetic-client", GOOGLE_CLIENT_SECRET:"synthetic-secret", FIT_REFRESH_KEY:"ab".repeat(32),
};

test("automatic access requires production, canonical origin and an independent key, not account sync", () => {
  assert.ok(returnConfig(env));
  for (const override of [{ APP_ORIGIN:"http://localhost:3000" },{ APP_ORIGIN:"https://preview.example" },
    { NODE_ENV:"development" as const },{ CONTEXT:"deploy-preview" },{ FIT_REFRESH_KEY:"" },{ FIT_REFRESH_KEY:"x".repeat(64) },
    { FIT_SYNC_KEY:env.FIT_REFRESH_KEY },{ GOOGLE_CLIENT_ID:"" },{ GOOGLE_CLIENT_SECRET:"" }]) {
    assert.equal(returnConfig({...env,...override}),undefined);
  }
  const midnight = new Date(2027,0,1).getTime();
  assert.ok(fresh(midnight,midnight+59000));
  assert.ok(!fresh(midnight-1,midnight));
  assert.ok(!fresh(midnight,midnight+60000));
});

test("automatic access has an unchecked localized choice, privacy controls and FAQ in every language", () => {
  for (const locale of Object.keys(languages)) {
    const automatic = returnCopy(locale);
    const props = {t:copy(locale),configured:true,unlinked:false,onGoogle() {}};
    const html = renderToStaticMarkup(createElement(GoogleConnection,{...props,automatic}));
    assert.match(html,/type="checkbox"/);
    assert.doesNotMatch(html,/checked=|start=auto/);
    assert.ok(html.includes(automatic.label) && html.includes(automatic.policy));
    assert.doesNotMatch(renderToStaticMarkup(createElement(GoogleConnection,props)),/type="checkbox"/);
    const privacy = renderToStaticMarkup(createElement(Privacy,{locale,automatic:true,onDisconnect() {}}));
    assert.ok(privacy.includes(automatic.disconnect) && privacy.includes(automatic.policy));
    assert.ok(renderToStaticMarkup(createElement(Faq,{locale,automatic:true})).includes(automatic.policy));
    if (locale !== "en") assert.notDeepEqual(automatic,returnCopy("en"));
  }
});

test("opted-in code exchange → two-day return uses encrypted read-only access, not a sync grant", async t => {
  Object.assign(process.env,env,{ FIT_SYNC_KEY:"", FIT_SYNC_LOCAL_CLIENT_ID:"" });
  t.mock.timers.enable({apis:["Date"],now:Date.UTC(2026,11,30,12)});
  const { GET, POST } = await import("../app/api/google/route");
  const url = `${site}/api/google`;
  function start(query: string, from = "same-origin") {
    const res = GET(new NextRequest(`${url}?start${query}`,{headers:{"sec-fetch-site":from}}));
    const consent = new URL(res.headers.get("location")!);
    return { params:consent.searchParams, auth:res.cookies.get("fit-auth")! };
  }
  assert.equal(start("").params.get("access_type"),"online");
  assert.equal(start("=auto","cross-site").params.get("access_type"),"online");
  const { params, auth } = start("=auto");
  assert.equal(params.get("scope"),scope);
  assert.equal(params.get("access_type"),"offline");
  assert.match(params.get("prompt")!,/consent/);
  assert.equal(params.get("code_challenge_method"),"S256");
  const callback = new NextRequest(`${url}?state=${params.get("state")}&code=synthetic-code`);
  callback.cookies.set(auth.name,auth.value);
  const pending = GET(callback).cookies.get("fit-code")!;
  const post = new NextRequest(url,{method:"POST",headers:{origin:site}});
  post.cookies.set(pending.name,pending.value);
  let identity = "private-synthetic-id", error = "", empty = false, grant = true;
  let activity = 0, exchanges = 0;
  t.mock.method(globalThis,"fetch",async (input: string,init: RequestInit) => {
    assert.equal(init.cache,"no-store");
    assert.equal(init.redirect,"error");
    if (input === "https://oauth2.googleapis.com/token") {
      const body = init.body as URLSearchParams;
      if (body.get("grant_type") === "authorization_code") {
        return Response.json({scope,access_token:"transient",refresh_token:grant ? "synthetic-offline" : undefined,
          refresh_token_expires_in:3*86400});
      }
      exchanges++;
      assert.equal(body.get("grant_type"),"refresh_token");
      assert.equal(body.get("refresh_token"),"synthetic-offline");
      assert.equal(body.get("scope"),null);
      return error ? Response.json({error},{status:400}) : Response.json({access_token:"transient",scope});
    }
    assert.ok(input.startsWith("https://health.googleapis.com/v4/users/me/"));
    if (input.endsWith("/identity")) return Response.json({healthUserId:identity});
    activity++;
    if (!empty && input.includes("/steps/")) {
      const {year} = JSON.parse(String(init.body)).range.start.date;
      return Response.json({rollupDataPoints:[{civilStartTime:{date:{year,month:1,day:1}},steps:{countSum:"25"}}]});
    }
    return Response.json({});
  });
  assert.equal((await (await POST(post)).json()).returnId,undefined);
  post.headers.set("x-fit-opt-in","yes");
  grant = false;
  assert.equal((await (await POST(post)).json()).returnId,undefined);
  grant = true;
  const login = await POST(post);
  const data = await login.json();
  assert.match(data.returnId,/^[\w-]{43}$/);
  const cookie = login.cookies.get(`__Secure-fit-return-${data.returnId}`)!;
  assert.ok(cookie.httpOnly && cookie.secure && cookie.sameSite === "strict");
  assert.equal(cookie.path,"/api/google/return");
  assert.equal(cookie.maxAge,3*86400);
  assert.doesNotMatch(JSON.stringify([data,cookie]),/synthetic-offline|transient|private-synthetic|synthetic-secret/);
  const request = (method = "POST") => {
    const req = new NextRequest(`${url}/return`,{method,headers:{origin:site,"x-fit-return":data.returnId,
      "x-fit-profile":data.google.profile,"x-timezone-offset":"0"}});
    req.cookies.set(cookie.name,cookie.value);
    return req;
  };
  t.mock.timers.tick(2*86400000);
  const foreign = request();
  foreign.headers.set("origin","https://other.example");
  assert.equal((await refresh(foreign)).status,403);
  const wrong = request();
  wrong.headers.set("x-fit-profile","B".repeat(43));
  assert.equal((await refresh(wrong)).status,401);
  const invalid = request();
  invalid.cookies.set(cookie.name,cookie.value+"x");
  assert.equal((await refresh(invalid)).status,401);
  assert.equal(exchanges,0);
  const returned = await refresh(request());
  assert.equal(returned.status,200);
  assert.match(returned.headers.get("cache-control")!,/no-store/);
  const next = await returned.json();
  assert.equal(next.google.profile,data.google.profile);
  assert.equal(next.google.fetchedAt,Date.now());
  assert.deepEqual(next.days,[{date:"2027-01-01",steps:25}]);
  assert.doesNotMatch(JSON.stringify(next),/transient|synthetic|ticket/);
  assert.equal(returned.cookies.get(cookie.name),undefined);
  empty = true;
  assert.equal((await refresh(request())).status,422);
  const count = activity;
  identity = "another-user";
  assert.equal((await refresh(request())).status,401);
  assert.equal(activity,count);
  error = "temporarily_unavailable";
  assert.equal((await refresh(request())).status,502);
  error = "invalid_grant";
  const revoked = await refresh(request());
  assert.equal(revoked.status,401);
  assert.equal(revoked.cookies.get(cookie.name)?.maxAge,0);
  t.mock.timers.tick(86400001);
  const before = exchanges;
  assert.equal((await refresh(request())).status,401);
  assert.equal(exchanges,before);
  delete process.env.FIT_REFRESH_KEY;
  assert.equal((await refresh(request())).status,503);
  assert.equal(start("=auto").params.get("access_type"),"online");
  const logout = await DELETE(request("DELETE"));
  assert.equal(logout.status,204);
  assert.equal(logout.cookies.get(cookie.name)?.maxAge,0);
});

test("automatic results require the same verified profile, fresh timestamp and nonempty Health data", async t => {
  const profile = "A".repeat(43), link = { profile,id:"B".repeat(43) };
  const days = [{date:"2026-01-01",steps:54}];
  const google = {profile,fetchedAt:2,localDates:[]};
  let result: object = {days,google};
  t.mock.method(globalThis,"fetch",async () => Response.json(result));
  assert.deepEqual((await readReturn(link)),{source:"Google Health",days,google});
  for (result of [{days:[],google},{days,google,emptyHealth:true},{days,google,syncFailed:true},
    {days,google:{...google,profile:link.id}},{days},{days,google:{...google,fetchedAt:1}}]) {
    assert.equal(await readReturn(link,{tab:"overview",source:"Google Health",days,google}),undefined);
  }
});
