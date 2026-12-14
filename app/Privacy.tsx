import { LogOut } from "lucide-react";
import type { Retention } from "../lib/activity-session";
import { copy } from "../lib/copy";
import type { Source } from "../lib/recap";
import { recoveryCopy } from "../lib/recovery-copy";
import { privacyCopy } from "./privacy-copy";
import { returnCopy } from "./return-copy";
import { syncCopy } from "./sync-copy";

export default function Privacy({ locale, onClear, retention, onRemember, source, sync, automatic, onDisconnect }: {
  locale: string;
  onClear?: () => void;
  retention?: Retention;
  onRemember?: () => void;
  source?: Source;
  automatic?: boolean;
  onDisconnect?: () => void;
  sync?: { hasHistory?: boolean; status?: "failed" | "deleted"; remove: () => void };
}) {
  const t = privacyCopy(locale);
  const s = syncCopy(locale);
  const guide = recoveryCopy(locale);
  return <div className="privacy-content">
    {onClear ? <>
      {source && <p>{copy(locale).data}: <b>{source}</b></p>}
      {retention && !(sync?.hasHistory && retention === "tab") && <p role="status"><b>{t.status[retention]}</b></p>}
      <p id="clear-info">{t.loaded}</p>
      <button type="button" className="action secondary" aria-describedby="clear-info" onClick={onClear}>
        <LogOut aria-hidden="true"/>{t.clear}
      </button>
      {onRemember && <>
        <p id="remember-info">{t.saved}</p>
        <button type="button" className="action" aria-describedby="remember-info" onClick={onRemember}>
          {source === "Google Health + Takeout" ? t.combined : t.remember}
        </button>
      </>}
    </> : sync?.hasHistory === false && !sync.status ? <p>{s.empty}</p>
      : !sync?.hasHistory && !sync?.status && <p>{t.visitor}</p>}
    {automatic && <details open={!!onDisconnect}>
      <summary>{returnCopy(locale).label}</summary>
      <p>{returnCopy(locale).policy}</p>
      {onDisconnect && <button type="button" className="action secondary" onClick={onDisconnect}>
        {returnCopy(locale).disconnect}
      </button>}
    </details>}
    {sync && <details open={!!sync.hasHistory || !!sync.status}>
      <summary>{s.title}</summary>
      <p>{s.privacy}</p>
      {sync.status && <p role={sync.status === "failed" ? "alert" : "status"}>{s[sync.status]}</p>}
      {sync.hasHistory && <button type="button" className="action secondary"
        onClick={() => { if (window.confirm(s.confirm)) sync.remove(); }}>{s.remove}</button>}
      {(sync.hasHistory === undefined || sync.status === "failed") &&
        <a className="inline" href="/api/google?start=manage" target={onClear ? "_blank" : "_self"} rel="noopener noreferrer">{s.reconnect}</a>}
    </details>}
    <details>
      <summary>{t.tab}</summary>
      <p>{t.saved}</p>
      <p>{t.refresh}</p>
      <p>{t.limits}</p>
    </details>
    <details>
      <summary>{t.files}</summary>
      <p>{t.local}</p>
      <p><b>{guide.title}:</b> {guide.policy}</p>
      <p>{t.sharing}</p>
    </details>
    <details>
      <summary>Google Health</summary>
      <p>{t.google}</p>
      <p>{copy(locale).refreshHelp}</p>
      <p>{t.signIn}</p>
      <p><a href="https://myaccount.google.com/connections" target="_blank" rel="noopener noreferrer">{t.revoke} ↗</a></p>
      <p>{t.policy} <a href="https://developers.google.com/terms/api-services-user-data-policy" lang="en"
        target="_blank" rel="noopener noreferrer">Google API Services User Data Policy ↗</a></p>
      <p lang="en">Fit Wrapped’s use of Google Health data adheres to the <a
        href="https://developers.google.com/health/policies/health-api-developer-user-data-policy"
        target="_blank" rel="noopener noreferrer">Google Health API Developer and User Data Policy ↗</a>, including Limited Use.</p>
    </details>
    <details>
      <summary>{t.goals}</summary>
      <p>{t.legacy}</p>
    </details>
  </div>;
}
