"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ArrowRight, ChevronDown, CirclePlay, Earth, ExternalLink, FileUp, Image, LoaderCircle, LogOut, Menu, Play, Plus, ShieldCheck, Sparkles, Target, Upload, Users, X } from "lucide-react";
import { demoDays, summarize, YEAR, type Day } from "../lib/recap";
import { highlights } from "../lib/periods";
import type { ArtCard } from "../lib/artwork";
import { copy, languages } from "../lib/copy";
import { activitySession } from "../lib/activity-session";
import { Athlete, Brand, Google } from "./Brand";
import Dashboard, { type Account, type Tab } from "./Dashboard";

const Story = dynamic(() => import("./Story"));
type Panel = "import" | "google" | "connecting" | "unlinked" | "loading" | "error" | "privacy" | "terms" | "how" | "data";
const healthConnectHelp = "https://support.google.com/googlehealth/answer/14506680";
const googleStart = "/api/google?start";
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
  const [demoCards,setDemoCards] = useState<ArtCard[]>();
  const [locale,setLocale] = useState("en");
  const [panel,setPanel] = useState<Panel>();
  const [error,setError] = useState("");
  const [menu,setMenu] = useState(false);
  const [invite,setInvite] = useState<string>();
  const initialized = useRef(false);
  const destination = useRef<Tab>("overview");
  const dialog = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const t = copy(locale);
  const busy = panel === "loading" || panel === "connecting";
  const titles = {import:t.importTitle, google:t.connect, connecting:t.checkingHealth, unlinked:t.unlinkedTitle,
    loading:t.loading, error:t.data, privacy:t.privacy, terms:t.terms, how:t.how, data:t.data};
  const features = [
    {icon:CirclePlay,title:t.monthlies,body:t.desc1,tab:"overview"},
    {icon:Target,title:t.goals,body:t.desc2,tab:"goals"},
    {icon:Users,title:t.matchups,body:t.desc3,tab:"matchups"},
    {icon:Image,title:t.cards,body:t.desc4,tab:"workouts"},
  ] as const;
  function fail(reason:string) {
    if (reason === "unlinked") return setPanel("unlinked");
    setError(errors[reason] || errors.api);
    setPanel("error");
  }
  function rememberDestination() {
    activitySession.beginGoogle(destination.current,destination.current === "matchups" ? invite : undefined);
    setAccount(undefined);
  }
  function clearShortcut(tab:Tab) {
    // Don't let the original shortcut override a later tab choice on reload.
    const url = new URL(location.href);
    url.searchParams.delete("view");
    if (tab !== "matchups") url.searchParams.delete("invite");
    if (url.href !== location.href) history.replaceState(null,"",url);
  }
  function open(days:Day[],source:Account["source"],tab:Tab,invitation?:string) {
    if (!days.length) return fail("empty");
    const next = {days, source, tab, invite:invitation};
    activitySession.save(next);
    clearShortcut(tab);
    setAccount(next);
    setMenu(false);
    setPanel(undefined);
    window.scrollTo(0,0);
  }
  function demo() {
    const {cards} = highlights(summarize(demoDays())!,String(YEAR),locale,t);
    // Include the demo label in the canvas itself, even on small screens.
    setDemoCards(cards.map(card => ({...card,eyebrow:`${t.sample} · ${card.eyebrow}`})));
    setPanel(undefined);
    setMenu(false);
  }
  function startFromDemo(next:"google" | "import") {
    setDemoCards(undefined);
    setPanel(next);
  }
  function feature(tab:Tab) {
    if (tab === "overview") return demo();
    destination.current = tab;
    if (tab === "workouts") return setPanel("data");
    setAccount({days:[],source:"Local",tab,invite});
    window.scrollTo(0,0);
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
    activitySession.clear();
    setAccount(undefined);
    setPanel(undefined);
    setInvite(undefined);
    destination.current = "overview";
    history.replaceState(null,"","/");
    window.scrollTo(0,0);
  }
  useEffect(() => {
    // Consume the one-time callback only once, including in React Strict Mode.
    if (initialized.current) return;
    initialized.current = true;
    const url = new URL(location.href);
    const {callback,invite:invitation,tab,activity} = activitySession.restore(url);
    try {
      const choice = localStorage.getItem("fit-lang") || navigator.language.split("-")[0];
      if (Object.hasOwn(languages,choice)) setLocale(choice);
    } catch { /* Browser storage is optional for local stories. */ }
    if (invitation) setInvite(invitation);
    destination.current = tab;
    if (!callback) {
      if (activity) setAccount({...activity,tab,invite:invitation});
      else if (tab === "goals" || tab === "matchups") setAccount({days:[],source:"Local",tab,invite:invitation});
      else if (url.searchParams.get("view")) setPanel("data");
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
    if (panel) dialog.current?.showModal();
    else dialog.current?.close();
  },[panel]);

  async function takeout(input:File) {
    activitySession.clear();
    setAccount(undefined);
    setPanel("loading");
    try {
      const {readImport} = await import("../lib/import");
      const {days,source} = await readImport(input);
      open(days,source,destination.current,invite);
    } catch { fail("file"); }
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
          {account ? <button className="action" onClick={exit} aria-label={t.leave}><LogOut/><span>{t.leave}</span></button> : preview}
          {!account && <button aria-label="Menu" aria-expanded={menu} className="burger" onClick={() => setMenu(!menu)}>{menu ? <X/> : <Menu/>}</button>}
        </div>
      </div>
    </header>
    {account ? <Dashboard key={account.source+account.days[0]?.date+account.days.length} account={account} locale={locale}
      selectTab={selectTab} change={() => { destination.current=account.tab; setPanel("data"); }}/> :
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
        <section id="features">
          <h2>{t.section}</h2>
          <div className="features">
            {features.map(({title,body,icon:Icon,tab},i) =>
              <button key={tab} onClick={() => feature(tab)} title={tab==="overview" ? t.demo : title}>
                <i className={`tone tone-${i}`}><Icon size={24}/></i>
                <ArrowRight size={19}/>
                <strong>{title}</strong>
                <span>{body}</span>
              </button>)}
          </div>
        </section>
        <section id="faq">
          <h2>{t.faq}</h2>
          {[[t.question1,t.answer1],[t.question2,t.answer2],[t.question3,t.answer3]].map(([q,a]) =>
            <details key={q}><summary>{q}<Plus/></summary><p>{a}</p></details>)}
        </section>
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
        <h2 id="panel-title" aria-live="polite">{titles[panel]}</h2>
        {panel === "how" && <>
          {[t.step1,t.step2,t.step3].map((step,i) => <p className="how-step" key={step}><b>{i+1}</b>{step}</p>)}
          {preview}
        </>}
        {panel === "google" && <>
          {configured && <p>{t.healthRequired}</p>}
          <p>{t.googleInfo}</p>
          {configured && <p>{t.sessionInfo}</p>}
          <a className="inline" href={healthConnectHelp} target="_blank" rel="noreferrer">Google Fit &amp; Health Connect ↗</a>
          {configured ?
            <a className="action primary" href={googleStart} onClick={rememberDestination}><span className="g"><Google/></span>{t.google}</a>
            : <p className="notice">{t.setup}</p>}
          <button className="action" onClick={() => setPanel("import")}>{t.importInstead}<ArrowRight/></button>
          {!configured && preview}
        </>}
        {panel === "unlinked" && <>
          <p>{t.unlinkedInfo}</p>
          <ol className="health-steps">
            <li>
              <p>{t.linkProfile}</p>
              <a className="action primary" href="https://fitbit.google.com/auth/signup" target="_blank" rel="noopener noreferrer">
                {t.connect}<ExternalLink/>
              </a>
            </li>
            <li><p>{t.linkHistory} <a href={healthConnectHelp} target="_blank" rel="noopener noreferrer">{t.more} ↗</a></p></li>
            {configured && <li>
              <p>{t.linkReturn}</p>
              <a className="action secondary" href={googleStart} onClick={rememberDestination}>
                <span className="g"><Google/></span>{t.retry}
              </a>
            </li>}
          </ol>
          <button className="fit-import" onClick={() => setPanel("import")}><Upload size={18}/>{t.importFit}</button>
        </>}
        {panel === "import" && <>
          <p><b>Google Fit · </b><a className="inline" href="https://takeout.google.com/" target="_blank" rel="noreferrer">Takeout ↗</a><br/>{t.fitFile}</p>
          <p><b>Apple Health</b><br/>{t.appleFile}</p>
          <small><ShieldCheck size={17}/>{t.local}</small>
          <p>{t.sessionInfo}</p>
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
        {panel === "privacy" && <>
          <p>Local files and photos stay in your browser. Google Health activity passes through our server once per import. Sign-in uses temporary cookies. We don’t request offline access or save activity history on our server.</p>
          <p>To restore your dashboard after a refresh, this tab temporarily keeps imported daily totals, workouts, the data source and your last dashboard tab in browser session storage. This snapshot doesn’t include credentials or update automatically. Reconnect or import again for new data.</p>
          <p>Choose <b>{t.leave}</b> to clear this tab’s snapshot, especially on a shared device. Browsers may restore closed tabs. If session storage is blocked or full, you may need to import again after refreshing.</p>
          <p>Goals are local by default. If you enable sync, the server stores your targets and activity labels, not your progress. Anyone with the pairing code can read, edit or delete those goals. You can delete the synced copy in Goals.</p>
          <p>Matchups use a membership cookie. The server stores challenge settings, your alias and the totals you explicitly share. Members see your alias and submitted totals. Leave a matchup or delete it as host to remove those records.</p>
          <p>Google data use follows the <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noreferrer">Google API Services User Data Policy</a>, including Limited Use. <a href="https://myaccount.google.com/connections" target="_blank" rel="noreferrer">Revoke access</a>.</p>
        </>}
        {panel === "terms" && <p>Fit Wrapped is independent of Google and Apple. Use only activity records you’re authorized to share. Results depend on your data coverage and may differ from your device. This is not medical advice. Review any card or challenge score before sharing it.</p>}
      </section>}
    </dialog>
  </div>;
}
