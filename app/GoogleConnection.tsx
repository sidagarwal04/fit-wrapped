import { ExternalLink } from "lucide-react";
import type { Copy } from "../lib/copy";
import { Google } from "./Brand";

type Props = {
  t: Copy;
  configured: boolean;
  disclosure?: string;
  unlinked: boolean;
  onGoogle: () => void;
  onImport?: () => void;
};

export default function GoogleConnection({ t, configured, disclosure, unlinked, onGoogle, onImport }: Props) {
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
    {disclosure ? <p>{disclosure}</p> : !unlinked && <p>{t.googleInfo}</p>}
    {unlinked ? steps : <details className="health-help">
      <summary>{t.setupHelp}</summary>
      {steps}
    </details>}
    {configured ?
      <a className={`action ${unlinked ? "secondary" : "primary"}`} href="/api/google?start" onClick={onGoogle}>
        <span className="g"><Google/></span>{unlinked ? t.retry : t.google}
      </a> : <p className="notice">{t.setup}</p>}
    {onImport && <button className="fit-import" onClick={onImport}>(<span>{t.importFit}</span>)</button>}
  </>;
}
