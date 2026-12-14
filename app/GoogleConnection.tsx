import { ExternalLink } from "lucide-react";
import { useId, useState } from "react";
import type { Copy } from "../lib/copy";
import type { returnCopy } from "./return-copy";
import { Google } from "./Brand";

type Props = {
  t: Copy;
  configured: boolean;
  disclosure?: string;
  unlinked: boolean;
  automatic?: ReturnType<typeof returnCopy>;
  onDisconnect?: () => void;
  onGoogle: (checked: boolean) => void;
  onImport?: () => void;
};

export default function GoogleConnection({ t, configured, disclosure, automatic, onDisconnect, unlinked, onGoogle, onImport }: Props) {
  const [checked,setChecked] = useState(false);
  const id = useId();
  const steps = <ol className="health-steps">
    <li>
      <p>{t.linkProfile}</p>
      <a className={`action ${unlinked ? "primary" : "secondary"}`} href="https://fitbit.google.com/auth/signup"
        target="_blank" rel="noopener noreferrer">
        {t.setupProfile}<ExternalLink aria-hidden="true"/>
      </a>
    </li>
    <li>
      <div>
        <p><b>{t.fitHistory}</b></p>
        <p>{t.syncFit}</p>
        <p>{t.linkHistory}</p>
        <p>{t.historyAccess} <a href="https://support.google.com/googlehealth/answer/14506680"
          target="_blank" rel="noopener noreferrer">{t.more} ↗</a></p>
      </div>
    </li>
    {configured && <li><p>{t.linkReturn}</p></li>}
  </ol>;

  return <>
    <p>{unlinked ? t.unlinkedInfo : t.healthRequired}</p>
    {disclosure ? <p>{disclosure}</p> : (!unlinked || automatic) && <p>{t.googleInfo}</p>}
    {unlinked ? steps : <details className="health-help">
      <summary>{t.setupHelp}</summary>
      {steps}
    </details>}
    {configured && automatic && <div className="remember-activity">
      {onDisconnect ? <button type="button" className="inline" onClick={onDisconnect}>{automatic.disconnect}</button>
        : <label><input type="checkbox" checked={checked} aria-describedby={id}
          onChange={e => setChecked(e.currentTarget.checked)}/>{automatic.label}</label>}
      <small id={id}>{automatic.policy}</small>
    </div>}
    {configured ?
      <a className={`action ${unlinked ? "secondary" : "primary"}`} href={automatic && checked ? "/api/google?start=auto" : "/api/google?start"}
        onClick={() => onGoogle(!!automatic && checked)}>
        <span className="g"><Google/></span>{unlinked ? t.retry : t.google}
      </a> : <p className="notice">{t.setup}</p>}
    {onImport && <button className="fit-import" onClick={onImport}>(<span>{t.importFit}</span>)</button>}
  </>;
}
