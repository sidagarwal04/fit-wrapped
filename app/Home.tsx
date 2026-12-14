"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ChevronDown, Earth, FileUp, LoaderCircle, LogOut, Menu, Play, ShieldCheck, Sparkles, Upload, X } from "lucide-react";
import { demoDays, summarize, YEAR, type Day } from "../lib/recap";
import { highlights } from "../lib/periods";
import type { StoryCard } from "../lib/artwork";
import { copy, languages } from "../lib/copy";
import { activitySession, fileSource, savedActivityKey, type Retention } from "../lib/activity-session";
import { coverageGap, mergeFitDays } from "../lib/fit-recovery";
import { googleSnapshot, refreshedActivity, type GoogleSnapshot } from "../lib/google-refresh";
import { chooseReturn, consumeChoice, readLink } from "../lib/return-client";
import { readImport } from "../lib/import";
import { closeSync, updateHistory, type SyncSession } from "../lib/sync-client";
import { recoveryCopy, takeoutUrl } from "../lib/recovery-copy";
import AppleImport from "./AppleImport";
import { Athlete, Brand, Google } from "./Brand";
import Dashboard, { type Account, type Tab } from "./Dashboard";
import Faq from "./Faq";
import Features from "./Features";
import FitRecovery from "./FitRecovery";
import FooterCredit from "./FooterCredit";
import GoogleConnection from "./GoogleConnection";
import Privacy from "./Privacy";
import { privacyCopy } from "./privacy-copy";
import { syncCopy } from "./sync-copy";
import { returnCopy } from "./return-copy";
import { useGoogleReturn } from "./useGoogleReturn";
import RememberActivity from "./RememberActivity";

const Story = dynamic(() => import("./Story"));
type Panel = "import" | "apple" | "google" | "connecting" | "unlinked" | "recovery" | "recovered" | "loading" | "error" | "privacy" | "terms" | "how" | "data" | "replace" | "refreshFailed";
type GoogleRead = { account: Account; sync?: SyncSession; syncFailed?: boolean; optedIn: boolean; returnId?: string };
const errors: Record<string,string> = {
  expired:"Your connection expired. Please start again with Google.",
  config:"Google sign-in hasn’t been configured on this site yet.",
  permission:"Grant read-only activity and fitness access when connecting, or use a local export.",
  quota:"Google Health is busy. Please try again later.",
  api:"We couldn’t read Google Health. Check the account in the Google Health app and try again.",
  empty:"No supported activity found. Check your sync settings or use another export.",
  file:"Choose a Google Fit Takeout ZIP, Daily activity metrics.csv, or an Apple Health export ZIP or XML.",
};

export default function Home({ configured, syncEnabled = false, automatic = false }: {
  configured:boolean; syncEnabled?:boolean; automatic?:boolean;
}) {
  const [account,setAccount] = useState<Account>();
  const [pending,setPending] = useState<GoogleRead>();
  const emptyProfile = useRef<GoogleSnapshot | undefined>(undefined);
  const [sync,setSync] = useState<SyncSession>();
  const [syncStatus,setSyncStatus] = useState<"failed" | "deleted">();
  const [remember,setRemember] = useState(true);
  const [retention,setRetention] = useState<Retention>();
  const [clearFailed,setClearFailed] = useState(false);
  const [importId,setImportId] = useState(0);
  const [demoCards,setDemoCards] = useState<StoryCard[]>();
  const [locale,setLocale] = useState("en");
  const [panel,setPanel] = useState<Panel>();
  const [error,setError] = useState("");
  const [menu,setMenu] = useState(false);
  const initialized = useRef(false);
  const revision = useRef(0);
  const destination = useRef<Tab>("overview");
  const dialog = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const t = copy(locale);
  const guide = recoveryCopy(locale);
  const privacy = privacyCopy(locale);
  const syncText = syncCopy(locale);
  const autoText = returnCopy(locale);
  const auto = useGoogleReturn({
    enabled:automatic && configured, account, paused:!!panel || !!demoCards || menu,
    removalFailed:() => setClearFailed(true),
    apply(next) {
      const result = { ...next, tab:account?.tab ?? destination.current };
      const stored = activitySession.save(result,retention === "saved",account ? "refresh" : "google");
      if (!stored) return false;
      setRetention(stored);
      setClearFailed(activitySession.removalFailed);
      setAccount(result);
      // A previous sync session's occupied dates no longer describe this read.
      if (sync) closeSync(sync);
      setSync(undefined);
      return true;
    },
  });
  const warning = retention === "fallback" || retention === "memory";
  const gap = account && coverageGap(account.source, account.days);
  // A missing month prompts the guide, but even a complete-looking snapshot
  // may have missing days. Only an in-memory sync session can offer upload.
  const canRecover = account?.source === "Google Health" || account?.source === "Google Health + Takeout";
  const busy = panel === "loading" || panel === "connecting";
  const titles = {import:t.importTitle, apple:t.importApple, google:canRecover ? t.refresh : t.connect, connecting:t.checkingHealth, unlinked:t.unlinkedTitle,
    replace:t.replace, refreshFailed:t.refresh,
    recovery:guide.title, recovered:guide.updated,
    loading:t.loading, error:t.data, privacy:t.privacy, terms:t.terms, how:t.how, data:t.data};
  function fail(reason:string) {
    if (reason === "unlinked") return setPanel("unlinked");
    setError(panel === "apple" ? t.invalidApple : errors[reason] || errors.api);
    setPanel("error");
  }
  function rememberDestination(checked: boolean) {
    revision.current++;
    setSync(undefined);
    setSyncStatus(undefined);
    chooseReturn(automatic && checked);
    activitySession.beginGoogle(destination.current);
  }
  function clearShortcut() {
    // Don't let the original shortcut override a later tab choice on reload.
    const url = new URL(location.href);
    url.searchParams.delete("view");
    if (url.href !== location.href) history.replaceState(null,"",url);
  }
  function commit(next:Account, persist = remember, mode: "import" | "google" | "refresh" = "import") {
    const result = activitySession.save(next,persist,mode);
    if (!result) {
      if (!activitySession.isCurrent()) exit(false);
      else if (mode === "refresh") setPanel("refreshFailed");
      else if (panel !== "recovery") fail("file");
      return false;
    }
    setClearFailed(activitySession.removalFailed);
    setRetention(result);
    setAccount(next);
    return true;
  }
  function openFile(days:Day[],source:Account["source"],tab:Tab,persist = remember) {
    if (!days.length) return fail("empty");
    if (!commit({days, source, tab}, persist)) return;
    auto.disconnect();
    endAccess();
    setRemember(persist);
    clearShortcut();
    // A new import must drop the previous name and photos, even for identical date ranges.
    setImportId(id => id + 1);
    setMenu(false);
    setPanel(undefined);
    window.scrollTo(0,0);
  }
  function acceptGoogle(read: GoogleRead, refreshing: boolean, persist: boolean) {
    setPending(undefined);
    if (!commit(read.account,persist,refreshing ? "refresh" : "google")) {
      if (read.sync) closeSync(read.sync);
      if (read.returnId) auto.discard(read.returnId);
      return;
    }
    auto.accept(read.account.google?.profile,read.optedIn,read.returnId);
    setSync(read.sync);
    setSyncStatus(read.syncFailed ? "failed" : undefined);
    setImportId(id => id + 1);
    const {source,days} = read.account;
    setPanel(!refreshing && !read.syncFailed && source === "Google Health" && coverageGap(source,days) ? "recovery" : undefined);
  }
  function endAccess() {
    emptyProfile.current = undefined;
    if (pending?.sync) closeSync(pending.sync);
    if (pending?.returnId) auto.discard(pending.returnId);
    setPending(undefined);
    if (sync) closeSync(sync);
    setSync(undefined);
    setSyncStatus(undefined);
  }
  function dismissPanel() {
    if (busy) return;
    // A management-only sign-in has no dashboard or Exit button.
    if ((!account && sync) || pending) endAccess();
    setPanel(undefined);
  }
  async function changeHistory(change: Parameters<typeof updateHistory>[1]) {
    if (!sync) return;
    const current = revision.current;
    setPanel("loading");
    try {
      const next = await updateHistory(sync,change);
      if (current !== revision.current) return;
      setSync(next);
      setSyncStatus(change.action === "remove" ? "deleted" : undefined);
    } catch {
      if (current !== revision.current) return;
      setSyncStatus("failed");
    }
    setPanel(change.action === "remove" ? "privacy" : "recovered");
  }
  function recover(additions: Day[], consent: boolean) {
    if (!canRecover && !sync) return false;
    const days = mergeFitDays(account?.days ?? [],additions);
    // Keep the result locally even if the optional upload fails. Only the
    // additions parsed from this ZIP are eligible; never send account.days.
    const prior = account?.google ?? emptyProfile.current;
    const google = prior && { ...prior, localDates: [...prior.localDates,...additions.map(day => day.date)] };
    if (!days || !commit({tab:account?.tab ?? destination.current,source:"Google Health + Takeout",days,google}, !sync && remember)) return false;
    if (sync && consent) void changeHistory({action:"save",consent,additions});
    else setPanel("recovered");
    return true;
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
    activitySession.selectTab(tab);
    clearShortcut();
    setAccount({...account,tab});
  }
  function goHome() {
    setMenu(false);
    if (account) selectTab("overview");
    else if (location.hash) history.replaceState(null,"",location.pathname + location.search);
    window.scrollTo(0,0);
  }
  function exit(forget = true) {
    revision.current++;
    auto.disconnect(forget);
    endAccess();
    setClearFailed(!activitySession.clear());
    setRetention(undefined);
    setAccount(undefined);
    setDemoCards(undefined);
    setPanel(undefined);
    destination.current = "overview";
    history.replaceState(null,"","/");
    window.scrollTo(0,0);
  }
  const invalidate = useEffectEvent(() => {
    if (!panel && auto.link && account?.google && readLink()?.id === auto.link.id) {
      const newer = activitySession.newerGoogle(auto.link.profile,account.google.fetchedAt);
      if (newer) {
        setAccount({...newer,tab:account.tab});
        if (sync) closeSync(sync);
        setSync(undefined);
        return;
      }
    }
    exit(false);
  });
  useEffect(() => {
    // Other tabs may forget or replace this recap while a file is being read,
    // or while this page is suspended in the back/forward cache.
    function check() {
      if (!activitySession.isCurrent()) invalidate();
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
    const {callback,tab,activity,remembered} = activitySession.restore(url);
    const optedIn = consumeChoice() && automatic;
    const returning = auto.restore(activity);
    try {
      const choice = localStorage.getItem("fit-lang") || navigator.language.split("-")[0];
      if (Object.hasOwn(languages,choice)) setLocale(choice);
    } catch { /* Browser storage is optional for local stories. */ }
    destination.current = tab;
    if (activity) {
      setAccount({...activity,tab});
      setRetention(remembered ? "saved" : "tab");
      if (!remembered && fileSource(activity.source)) setRemember(false);
    }
    if (!callback) {
      const shortcut = url.searchParams.get("view");
      // Strip retired links without dropping unrelated parameters or a valid shortcut.
      if (shortcut !== tab) url.searchParams.delete("view");
      url.searchParams.delete("invite");
      if (url.href !== location.href) history.replaceState(null,"",url);
      if (!activity && shortcut === tab && !(automatic && returning)) setPanel("data");
      return;
    }
    history.replaceState(null,"","/");
    function failed(reason: string) {
      if (activity && reason !== "unlinked") setPanel("refreshFailed");
      else fail(reason);
    }
    if (url.hash !== "#connected") return failed(url.hash.slice(7));
    setPanel("connecting");
    const current = revision.current;
    fetch("/api/google",{method:"POST",headers:{"x-timezone-offset":String(new Date().getTimezoneOffset()),
      ...(optedIn && {"x-fit-opt-in":"yes"})}})
      .then(async response => {
        const result = await response.json();
        if (current !== revision.current) {
          if (result.returnId) auto.discard(result.returnId);
          return;
        }
        if (result.error) return failed(result.error);
        if (!response.ok || !Array.isArray(result.days)) return failed("api");
        if (result.manage) {
          // Identity-only management never attaches access to a local recap.
          setAccount(undefined);
          setRetention(undefined);
          setSync(result.sync);
          if (result.syncFailed) setSyncStatus("failed");
          return setPanel("privacy");
        }
        if (activity && (result.syncFailed || result.emptyHealth || !result.days.length)) {
          if (result.sync) closeSync(result.sync);
          return failed("empty");
        }
        const google = googleSnapshot({...result.google, localDates:[]}, result.days)
          ?? { fetchedAt: Date.now(), localDates: [] };
        if (!result.days.length) {
          if (!result.sync) return failed("empty");
          emptyProfile.current = google;
          setSync(result.sync);
          return setPanel("recovery");
        }
        const {activity: next,replace} = refreshedActivity(activity,result.days,google,result.recovered);
        const read = { account:{...next,tab}, sync:result.sync, syncFailed:result.syncFailed, optedIn, returnId:result.returnId };
        if (replace) {
          setPending(read);
          return setPanel("replace");
        }
        acceptGoogle(read,!!activity,remembered);
      }).catch(() => { if (current === revision.current) failed("api"); });
  },[]);
  useEffect(() => { document.documentElement.lang = locale; },[locale]);
  useEffect(() => {
    const sheet = dialog.current;
    if (!sheet) return;
    if (!panel) return sheet.close();
    sheet.showModal();
    if (panel === "recovery" || panel === "recovered" || panel === "replace" || panel === "refreshFailed") sheet.querySelector("h2")?.focus();
    // Switching from a scrolled setup guide to Takeout should start at the title.
    sheet.scrollTop = 0;
  },[panel]);

  async function takeout(input:File) {
    const current = revision.current;
    setPanel("loading");
    try {
      const {days,source} = await readImport(input);
      if (current === revision.current) openFile(days,source,destination.current);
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
          {account ?
            <button className="action" onClick={() => exit()} aria-label={t.leave} title={retention && privacy.clear}>
              <LogOut/><span>{t.leave}</span>
            </button>
            : preview}
          {!account && <button aria-label="Menu" aria-expanded={menu} className="burger" onClick={() => setMenu(!menu)}>{menu ? <X/> : <Menu/>}</button>}
        </div>
      </div>
    </header>
    {clearFailed && <p className="storage-status shell" role="alert">{privacy.clearFailed}</p>}
    {syncStatus === "failed" && !panel && <p className="storage-status shell" role="alert">{syncText.failed}</p>}
    {warning && <p className="storage-status shell" role="alert">{privacy.status[retention]}</p>}
    {auto.status && !panel && !(account && auto.status === "reading") && <p className="storage-status shell" role="status">
      {auto.status === "reading" ? t.checkingHealth : <>
        {auto.status === "failed" && account ? t.refreshFailed : autoText.reconnect}{" "}
        {configured && <button className="inline" onClick={() => {
          if (account) destination.current = account.tab;
          setPanel("google");
        }}>{t.google}</button>}
      </>}
    </p>}
    {account ? <Dashboard key={importId} account={account} locale={locale} selectTab={selectTab}
      configured={configured} onAction={next => { destination.current=account.tab; setPanel(next); }}/> :
      <main className="shell">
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
        <Faq locale={locale} automatic={automatic}/>
      </main>}
    <footer className="shell">
      <FooterCredit locale={locale}/>
      <button aria-haspopup="dialog" onClick={() => setPanel("privacy")}>{t.privacy}</button>
      <button aria-haspopup="dialog" onClick={() => setPanel("terms")}>{t.terms}</button>
    </footer>
    {demoCards && <Story cards={demoCards} locale={locale} close={() => setDemoCards(undefined)}
      demoActions={<>
        {configured && <button className="action primary" onClick={() => startFromDemo("google")}>
          <span className="g"><Google/></span>{t.connect}
        </button>}
        <button className={configured ? "action" : "action primary"} onClick={() => startFromDemo("import")}>
          <Upload/>{t.upload}
        </button>
      </>}/>}
    <dialog className="sheet" ref={dialog} aria-labelledby="panel-title"
      onCancel={e => {e.preventDefault(); dismissPanel();}}
      onClick={e => {if(e.target===dialog.current) dismissPanel();}}>
      {panel && <section>
        {!busy && <button className="fw-close" aria-label={t.close} onClick={dismissPanel}><X/></button>}
        <h2 id="panel-title" tabIndex={-1} aria-live="polite">{titles[panel]}</h2>
        {panel === "how" && <>
          {[t.step1,t.step2,t.step3].map((step,i) => <p className="how-step" key={step}><b>{i+1}</b>{step}</p>)}
          {preview}
        </>}
        {panel === "replace" && pending && <>
          <p id="replace-google" className="notice">{t.replaceGoogle}</p>
          <button className="action secondary" onClick={dismissPanel}>{t.cancel}</button>
          <button className="action primary" aria-describedby="replace-google" onClick={() => acceptGoogle(pending,true,false)}>{t.replace}</button>
        </>}
        {panel === "refreshFailed" && <p role="alert">{t.refreshFailed}</p>}
        {(panel === "google" || panel === "unlinked") && configured && <small>
          {retention === "memory" ? privacy.status.memory : canRecover ? t.refreshHelp : privacy.replace}
        </small>}
        {(panel === "google" || panel === "unlinked") && retention !== "memory" &&
          <GoogleConnection t={t} configured={configured} unlinked={panel === "unlinked"}
            automatic={automatic ? autoText : undefined}
            onDisconnect={auto.connected ? () => auto.disconnect() : undefined}
            disclosure={syncEnabled ? `${privacy.google} ${syncText.disclosure}` : undefined}
            onGoogle={rememberDestination} onImport={account ? undefined : () => setPanel("import")}/>}
        {panel === "google" && !configured && preview}
        {panel === "recovery" && (canRecover || sync) && <FitRecovery locale={locale} gap={gap} days={account?.days ?? []}
          canSync={!!sync}
          remember={remember} onRemember={setRemember}
          onMerge={recover} onContinue={dismissPanel}/>}
        {panel === "recovered" && account && <>
          <p>{t.tracked}: {account.days.length.toLocaleString(locale)}</p>
          {syncStatus === "failed" && <small role="alert">{syncText.failed}</small>}
          {retention && retention !== "saved" && (!sync || warning) && <small role={warning ? "alert" : "status"}>{privacy.status[retention]}</small>}
          <button className="action primary" onClick={() => setPanel(undefined)}>{t.close}</button>
        </>}
        {panel === "apple" && account && <AppleImport locale={locale} source={account.source} hasSync={!!sync}
          remember={remember} onCancel={dismissPanel}
          onReplace={(days,persist) => openFile(days,"Apple Health",account.tab,persist)}/>}
        {panel === "import" && !account && <>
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
          {!account && <>{google}{upload}{preview}</>}
        </>}
        {panel === "privacy" && <Privacy locale={locale} retention={retention}
          automatic={automatic || auto.connected} onDisconnect={auto.connected ? () => auto.disconnect() : undefined}
          sync={syncEnabled ? {hasHistory:sync?.hasHistory,status:syncStatus,remove:() => void changeHistory({action:"remove"})} : undefined}
          onRemember={retention !== "saved" && fileSource(account?.source) ? rememberCurrent : undefined}
          source={account?.source}
          onClear={account?.days.length ? () => exit() : undefined}/>}
        {panel === "terms" && <p>Fit Wrapped is independent of Google and Apple. Use only activity records you’re authorized to share. Results depend on your data coverage and may differ from your device. This is not medical advice. Review your cards and videos before sharing them.</p>}
      </section>}
    </dialog>
  </div>;
}
