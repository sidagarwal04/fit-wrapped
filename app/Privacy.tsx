import { LogOut } from "lucide-react";
import type { Retention } from "../lib/activity-session";
import { recoveryCopy } from "../lib/recovery-copy";
import { privacyCopy } from "./privacy-copy";

export default function Privacy({ locale, onClear, retention, onRemember, combined }: {
  locale: string;
  onClear?: () => void;
  retention?: Retention;
  onRemember?: () => void;
  combined?: boolean;
}) {
  const t = privacyCopy(locale);
  const guide = recoveryCopy(locale);
  return <div className="privacy-content">
    {onClear ? <>
      {retention && <p role="status"><b>{t.status[retention]}</b></p>}
      <p id="clear-info">{t.loaded}</p>
      <button type="button" className="action secondary" aria-describedby="clear-info" onClick={onClear}>
        <LogOut aria-hidden="true"/>{t.clear}
      </button>
      {onRemember && <>
        <p id="remember-info">{t.saved}</p>
        <button type="button" className="action" aria-describedby="remember-info" onClick={onRemember}>
          {combined ? t.combined : t.remember}
        </button>
      </>}
    </> : <p>{t.visitor}</p>}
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
      <p>{t.signIn}</p>
      <p><a href="https://myaccount.google.com/connections" target="_blank" rel="noopener noreferrer">{t.revoke} ↗</a></p>
      <p>{t.policy} <a href="https://developers.google.com/terms/api-services-user-data-policy" lang="en"
        target="_blank" rel="noopener noreferrer">Google API Services User Data Policy ↗</a></p>
    </details>
    <details>
      <summary>{t.matchups}</summary>
      <p>{t.members}</p>
      <p>{t.retention}</p>
      <p>{t.cookie}</p>
    </details>
    <details>
      <summary>{t.goals}</summary>
      <p>{t.legacy}</p>
    </details>
  </div>;
}
