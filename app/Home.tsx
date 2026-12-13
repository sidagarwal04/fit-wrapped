"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ChevronDown, Earth, FileUp, LoaderCircle, LogOut, Menu, Play, ShieldCheck, Sparkles, Upload, Users, X } from "lucide-react";
import { demoDays, summarize, YEAR, type Day } from "../lib/recap";
import { highlights } from "../lib/periods";
import type { StoryCard } from "../lib/artwork";
import { copy, languages } from "../lib/copy";
import { activitySession, fileSource, savedActivityKey, type Retention } from "../lib/activity-session";
import { coverageGap } from "../lib/fit-recovery";
import { recoveryCopy, takeoutUrl } from "../lib/recovery-copy";
import { Athlete, Brand, Google } from "./Brand";
import Dashboard, { type Account, type Tab } from "./Dashboard";
import Faq from "./Faq";
import Features from "./Features";
import FitRecovery from "./FitRecovery";
import GoogleConnection from "./GoogleConnection";
import Privacy from "./Privacy";
import { privacyCopy } from "./privacy-copy";
import RememberActivity from "./RememberActivity";

const Story = dynamic(() => import("./Story"));
type Panel = "import" | "google" | "connecting" | "unlinked" | "recovery" | "recovered" | "loading" | "error" | "privacy" | "terms" | "how" | "data";
const errors: Record<string,string> = {
  expired:"Your connection expired. Please start again with Google.",
  config:"Google sign-in hasn’t been configured on this site yet.",
  permission:"Grant read-only activity and fitness access when connecting, or use a local export.",
  quota:"Google Health is busy. Please try again later.",
  api:"We couldn’t read Google Health. Check the account in the Google Health app and try again.",
  empty:"No supported activity found. Check your sync settings or use another export.",
  file:"Choose a Google Fit Takeout ZIP, Daily activity metrics.csv, or an Apple Health export ZIP or XML.",
};

export default function Home({ configured }: { configured:boolean }) {
  const [account,setAccount] = useState<Account>();
  const [remember,setRemember] = useState(true);
  const [retention,setRetention] = useState<Retention>();
  const [clearFailed,setClearFailed] = useState(false);
  const [importId,setImportId] = useState(0);
  const [demoCards,setDemoCards] = useState<StoryCard[]>();
  const [locale,setLocale] = useState("en");
  const [panel,setPanel] = useState<Panel>();
  const [error,setError] = useState("");
  const [menu,setMenu] = useState(false);
  const [invite,setInvite] = useState<string>();
  const initialized = useRef(false);
  const revision = useRef(0);
  const destination = useRef<Tab>("overview");
  const dialog = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const t = copy(locale);
  const guide = recoveryCopy(locale);
  const privacy = privacyCopy(locale);
  const warning = retention === "fallback" || retention === "memory";
  const gap = account && coverageGap(account.source, account.days);
  const busy = panel === "loading" || panel === "connecting";
  const titles = {import:t.importTitle, google:t.connect, connecting:t.checkingHealth, unlinked:t.unlinkedTitle,
    recovery:guide.title, recovered:guide.updated,
    loading:t.loading, error:t.data, privacy:t.privacy, terms:t.terms, how:t.how, data:t.data};
  function fail(reason:string) {
    if (reason === "unlinked") return setPanel("unlinked");
    setError(errors[reason] || errors.api);
    setPanel("error");
  }
  function rememberDestination() {
    activitySession.beginGoogle(destination.current,destination.current === "matchups" ? invite : undefined);
    setAccount(undefined);
    setRetention(undefined);
  }
  function clearShortcut(tab:Tab) {
    // Don't let the original shortcut override a later tab choice on reload.
    const url = new URL(location.href);
    url.searchParams.delete("view");
    if (tab !== "matchups") url.searchParams.delete("invite");
    if (url.href !== location.href) history.replaceState(null,"",url);
  }
  function commit(next:Account, persist = remember) {
    const result = activitySession.save(next,persist);
    if (!result) {
      if (activitySession.isCurrent()) fail("file");
      else exit();
      return false;
    }
    setClearFailed(activitySession.removalFailed);
    setRetention(result);
    setAccount(next);
    return true;
  }
  function open(days:Day[],source:Account["source"],tab:Tab,invitation?:string) {
    if (!days.length) return fail("empty");
    if (!commit({days, source, tab, invite:invitation})) return;
    clearShortcut(tab);
    // A new import must drop the previous name and photos, even for identical date ranges.
    setImportId(id => id + 1);
    setMenu(false);
    // Only a fresh connection opens the guide. Reloads restore the dashboard
    // directly, with the same optional entry until the gap is filled.
    setPanel(coverageGap(source,days) ? "recovery" : undefined);
    window.scrollTo(0,0);
  }
  function recover(days: Day[]) {
    if (!account || !gap) return;
    // Keep the dashboard mounted so the name, designs, view and invite survive.
    if (commit({...account,source:"Google Health + Takeout",days})) setPanel("recovered");
  }
  function rememberCurrent() {
    if (!account || !fileSource(account.source)) return;
    if (commit(account,true)) setRemember(true);
  }
  function demo() {
    const {cards} = highlights(summarize(demoDays())!,String(YEAR),locale,t);
    // Include the demo label in the canvas itself, even on small screens.
    setDemoCards(cards.map(card => ({...card,demoLabel:t.sample})));
    setPanel(undefined);
    setMenu(false);
  }
  function startFromDemo(next:"google" | "import") {
    setDemoCards(undefined);
    setPanel(next);
  }
  function selectTab(tab:Tab) {
    if (!account) return;
    if (!account.days.length && (tab === "overview" || tab === "workouts")) {
      destination.current = tab;
      setPanel("data");
      return;
    }
    if (account.days.length) {
      activitySession.selectTab(tab);
      clearShortcut(tab);
    }
    setAccount({...account,tab});
  }
  function goHome() {
    setMenu(false);
    if (account) selectTab("overview");
    else if (location.hash) history.replaceState(null,"",location.pathname + location.search);
    window.scrollTo(0,0);
  }
  function exit() {
    revision.current++;
    setClearFailed(!activitySession.clear());
    setRetention(undefined);
    setAccount(undefined);
    setDemoCards(undefined);
    setPanel(undefined);
    setInvite(undefined);
    destination.current = "overview";
    history.replaceState(null,"","/");
    window.scrollTo(0,0);
  }
  useEffect(() => {
    // Other tabs may forget or replace this recap while a file is being read,
    // or while this page is suspended in the back/forward cache.
    function check() {
      if (!activitySession.isCurrent()) exit();
    }
    function changed(event: StorageEvent) {
      if (event.key === savedActivityKey || event.key === null) check();
    }
    window.addEventListener("storage",changed);
    window.addEventListener("pageshow",check);
    return () => {
      window.removeEventListener("storage",changed);
      window.removeEventListener("pageshow",check);
    };
  },[]);
  useEffect(() => {
    // Consume the one-time callback only once, including in React Strict Mode.
    if (initialized.current) return;
    initialized.current = true;
    const url = new URL(location.href);
    const {callback,invite:invitation,tab,activity,remembered} = activitySession.restore(url);
    try {
      const choice = localStorage.getItem("fit-lang") || navigator.language.split("-")[0];
      if (Object.hasOwn(languages,choice)) setLocale(choice);
    } catch { /* Browser storage is optional for local stories. */ }
    if (invitation) setInvite(invitation);
    destination.current = tab;
    if (!callback) {
      const shortcut = url.searchParams.get("view");
      if (shortcut && shortcut !== tab) clearShortcut(tab);
      if (activity) {
        setAccount({...activity,tab,invite:invitation});
        setRetention(remembered ? "saved" : "tab");
        if (!remembered && fileSource(activity.source)) setRemember(false);
      }
      else if (tab === "matchups") setAccount({days:[],source:"Local",tab,invite:invitation});
      else if (shortcut) setPanel("data");
      return;
    }
    history.replaceState(null,"",invitation ? `/?invite=${encodeURIComponent(invitation)}` : "/");
    if (url.hash !== "#connected") return fail(url.hash.slice(7));
    setPanel("connecting");
    fetch("/api/google",{method:"POST",headers:{"x-timezone-offset":String(new Date().getTimezoneOffset())}})
      .then(r => r.json()).then(result => {
        if (result.error) return fail(result.error);
        open(result.days,"Google Health",tab,invitation);
      }).catch(() => fail("api"));
  },[]);
  useEffect(() => { document.documentElement.lang = locale; },[locale]);
  useEffect(() => {
    const sheet = dialog.current;
    if (!sheet) return;
    if (!panel) return sheet.close();
    sheet.showModal();
    if (panel === "recovery" || panel === "recovered") sheet.querySelector("h2")?.focus();
    // Switching from a scrolled setup guide to Takeout should start at the title.
    sheet.scrollTop = 0;
  },[panel]);

  async function takeout(input:File) {
    const current = revision.current;
    setPanel("loading");
    try {
      const {readImport} = await import("../lib/import");
      const {days,source} = await readImport(input);
      if (current === revision.current) open(days,source,destination.current,invite);
    } catch { if (current === revision.current) fail("file"); }
  }
  const google = <button className="action primary" onClick={() => setPanel("google")}><span className="g"><Google/></span>{t.google}</button>;
  const upload = <button className="action" onClick={() => setPanel("import")}><Upload/>{t.upload}</button>;
  const preview = <button className="action secondary" onClick={demo}><Play fill="currentColor"/>{t.demo}</button>;
  return <div className={account ? "app-mode" : "landing"}>
    <header className="topbar">
      <div className="shell">
        <button className="logo" onClick={goHome}><Brand/></button>
        {!account && <nav className={menu ? "open" : ""}>
          <button onClick={() => {setPanel("how"); setMenu(false);}}>{t.how}</button>
          <a href="#features" onClick={() => setMenu(false)}>{t.features}</a>
          <a href="#faq" onClick={() => setMenu(false)}>{t.faq}</a>
        </nav>}
        <div className="utilities">
          <label className="picker lang"><Earth size={18}/><span>{locale.toUpperCase()}</span><ChevronDown size={15}/>
            <select aria-label="Language" value={locale} onChange={e => {
              setLocale(e.target.value);
              try { localStorage.setItem("fit-lang",e.target.value); } catch {}
            }}>
              {Object.entries(languages).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          {account ? <button className="action" onClick={exit} aria-label={t.leave} title={retention && privacy.clear}>
            <LogOut/><span>{t.leave}</span>
          </button> : preview}
          {!account && <button aria-label="Menu" aria-expanded={menu} className="burger" onClick={() => setMenu(!menu)}>{menu ? <X/> : <Menu/>}</button>}
        </div>
      </div>
    </header>
    {clearFailed && <p className="storage-status shell" role="alert">{privacy.clearFailed}</p>}
    {retention && <div className="storage-status shell" role={warning ? "alert" : "status"}>
      {privacy.status[retention]}
      <button onClick={() => setPanel("privacy")} aria-haspopup="dialog">{t.privacy}</button>
    </div>}
    {account ? <Dashboard key={importId} account={account} locale={locale}
      onRecover={gap ? () => setPanel("recovery") : undefined}
      selectTab={selectTab} change={next => { destination.current=account.tab; setPanel(next); }}/> :
      <main className="shell">
        {invite && <div className="invitation"><Users/>{t.joined}</div>}
        <section className="hero">
          <div className="intro">
            <div className="review"><Sparkles size={17} fill="currentColor"/>{t.review}</div>
            <h1>{t.line1}<br/><em>{t.line2}</em></h1>
            <p>{t.lead}</p>
            <div className="cta">{google}{upload}</div>
            <small><ShieldCheck size={17}/>{t.note}</small>
          </div>
          <Athlete t={t} locale={locale}/>
        </section>
        <Features t={t}/>
        <Faq locale={locale}/>
      </main>}
    <footer className="shell"><span>Fit Wrapped · Sid Agarwal</span>
      <button onClick={() => setPanel("privacy")}>{t.privacy}</button><button onClick={() => setPanel("terms")}>{t.terms}</button>
    </footer>
    {demoCards && <Story cards={demoCards} t={t} close={() => setDemoCards(undefined)}
      demoActions={<>
        {configured && <button className="action primary" onClick={() => startFromDemo("google")}>
          <span className="g"><Google/></span>{t.connect}
        </button>}
        <button className={configured ? "action" : "action primary"} onClick={() => startFromDemo("import")}>
          <Upload/>{t.upload}
        </button>
      </>}/>}
    <dialog className="sheet" ref={dialog} aria-labelledby="panel-title"
      onCancel={e => {e.preventDefault(); if(!busy) setPanel(undefined);}}
      onKeyDown={e => {if (e.key === "Escape" && !busy) setPanel(undefined);}}
      onClick={e => {if(e.target===dialog.current && !busy) setPanel(undefined);}}>
      {panel && <section>
        {!busy && <button className="fw-close" aria-label={t.close} onClick={() => setPanel(undefined)}><X/></button>}
        <h2 id="panel-title" tabIndex={-1} aria-live="polite">{titles[panel]}</h2>
        {panel === "how" && <>
          {[t.step1,t.step2,t.step3].map((step,i) => <p className="how-step" key={step}><b>{i+1}</b>{step}</p>)}
          {preview}
        </>}
        {(panel === "google" || panel === "unlinked") && configured && <small>{privacy.replace}</small>}
        {(panel === "google" || panel === "unlinked") &&
          <GoogleConnection t={t} configured={configured} unlinked={panel === "unlinked"}
            onGoogle={rememberDestination} onImport={() => setPanel("import")}/>}
        {panel === "google" && !configured && preview}
        {panel === "recovery" && gap && account && <FitRecovery locale={locale} gap={gap} days={account.days}
          remember={remember} onRemember={setRemember}
          onMerge={recover} onContinue={() => setPanel(undefined)}/>}
        {panel === "recovered" && account && <>
          <p>{t.tracked}: {account.days.length.toLocaleString(locale)}</p>
          {retention && <small role={warning ? "alert" : "status"}>{privacy.status[retention]}</small>}
          <button className="action primary" onClick={() => setPanel(undefined)}>{t.close}</button>
        </>}
        {panel === "import" && <>
          <p><b>Google Fit · </b><a className="inline" href={takeoutUrl} target="_blank" rel="noopener noreferrer">Takeout ↗</a>
            <br/>{guide.create}<br/>{t.fitFile}</p>
          <p><b>Apple Health</b><br/>{t.appleFile}</p>
          <small><ShieldCheck size={17}/>{t.local}</small>
          <RememberActivity locale={locale} checked={remember} onChange={setRemember}/>
          <input hidden type="file" accept=".zip,.csv,.xml" ref={file} onChange={e => {
            const input = e.target.files?.[0];
            if(input) void takeout(input);
            e.target.value = "";
          }}/>
          <button className="action primary" onClick={() => file.current?.click()}><FileUp/>{t.choose}</button>
        </>}
        {busy && <LoaderCircle role="status" className="spin"/>}
        {(panel === "data" || panel === "error") && <>
          {panel === "error" && <p role="alert">{error}</p>}
          {google}{upload}{!account && preview}
        </>}
        {panel === "privacy" && <Privacy locale={locale} retention={retention}
          onRemember={retention !== "saved" && fileSource(account?.source) ? rememberCurrent : undefined}
          combined={account?.source === "Google Health + Takeout"}
          onClear={account?.days.length ? exit : undefined}/>}
        {panel === "terms" && <p>Fit Wrapped is independent of Google and Apple. Use only activity records you’re authorized to share. Results depend on your data coverage and may differ from your device. This is not medical advice. Review any card or challenge score before sharing it.</p>}
      </section>}
    </dialog>
  </div>;
}
