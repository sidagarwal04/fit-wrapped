import { useEffect, useRef, useState } from "react";
import { ExternalLink, FileUp, LoaderCircle, ShieldCheck } from "lucide-react";
import { copy } from "../lib/copy";
import { fitAdditions, type CoverageGap } from "../lib/fit-recovery";
import type { Day } from "../lib/recap";
import { recoveryCopy, takeoutUrl } from "../lib/recovery-copy";
import RememberActivity from "./RememberActivity";
import { syncCopy } from "./sync-copy";

type Props = {
  locale: string;
  gap?: CoverageGap;
  days: Day[];
  canSync?: boolean;
  remember: boolean;
  onRemember: (value: boolean) => void;
  onMerge: (additions: Day[], consent: boolean) => void;
  onContinue: () => void;
};

export default function FitRecovery({ locale, gap, days, canSync, remember, onRemember, onMerge, onContinue }: Props) {
  const t = copy(locale);
  const guide = recoveryCopy(locale);
  const [consent, setConsent] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const [status, setStatus] = useState<"reading" | "invalid" | "unchanged">();
  useEffect(() => () => request.current?.abort(), []);

  async function read(file: File) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setStatus("reading");
    try {
      const { readFitZip } = await import("../lib/import");
      const additions = fitAdditions(days, await readFitZip(file, controller.signal));
      if (controller.signal.aborted) return;
      if (additions.length) onMerge(additions, !!canSync && consent);
      else setStatus("unchanged");
    } catch {
      if (!controller.signal.aborted) setStatus("invalid");
    } finally {
      request.current = null;
    }
  }

  return <>
    {gap && <p>{guide[gap.kind].replace("{date}", new Date(gap.first).toLocaleDateString(locale,
      { month: "long", day: "numeric", timeZone: "UTC" }))}</p>}
    <ol className="health-steps">
      <li>
        <p>{guide.create}</p>
        <a className="action primary" href={takeoutUrl}
          target="_blank" rel="noopener noreferrer">
          {guide.export}<ExternalLink aria-hidden="true"/>
        </a>
      </li>
      <li>
        <p>{guide.wait}</p>
        {canSync ? <div className="remember-activity">
          <label><input type="checkbox" checked={consent} disabled={status === "reading"}
            onChange={event => setConsent(event.currentTarget.checked)}/>{syncCopy(locale).consent}</label>
        </div> : <RememberActivity locale={locale} combined checked={remember} onChange={onRemember} disabled={status === "reading"}/>}
        <input hidden type="file" ref={input} accept=".zip" onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void read(file);
        }}/>
        <button className="action" disabled={status === "reading"} onClick={() => input.current?.click()}>
          <FileUp aria-hidden="true"/>{guide.importZip}
        </button>
      </li>
    </ol>
    {status === "reading" && <small role="status"><LoaderCircle className="spin" aria-hidden="true"/>{t.loading}</small>}
    {(status === "invalid" || status === "unchanged") && <p className="notice" role="alert">{guide[status]}</p>}
    <small><ShieldCheck size={17} aria-hidden="true"/>{guide.policy} {t.local}</small>
    <button className="action secondary" onClick={onContinue}>
      {days.length ? guide.continue((gap?.count ?? days.length).toLocaleString(locale)) : t.close}
    </button>
  </>;
}
