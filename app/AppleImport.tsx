import { useEffect, useRef, useState } from "react";
import { FileUp, LoaderCircle, ShieldCheck } from "lucide-react";
import { copy } from "../lib/copy";
import { readImport } from "../lib/import";
import type { Day, Source } from "../lib/recap";
import RememberActivity from "./RememberActivity";

export default function AppleImport({ locale, source, hasSync, remember, onReplace, onCancel }: {
  locale: string;
  source: Source;
  hasSync: boolean;
  remember: boolean;
  onReplace: (days: Day[], persist: boolean) => void;
  onCancel: () => void;
}) {
  const t = copy(locale);
  const file = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const [persist, setPersist] = useState(remember);
  const [status, setStatus] = useState<"reading" | "invalid">();
  const [pending, setPending] = useState<Day[]>();
  useEffect(() => () => request.current?.abort(), []);

  async function read(input: File) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setStatus("reading");
    try {
      const result = await readImport(input, { appleOnly: true, signal: controller.signal });
      if (controller.signal.aborted) return;
      if (result.source === "Apple Health" && result.days.length) setPending(result.days);
      else setStatus("invalid");
    } catch {
      if (!controller.signal.aborted) setStatus("invalid");
    } finally {
      request.current = null;
    }
  }

  // Keep the previous dashboard, local copy and sync access until explicit confirmation.
  if (pending) return <>
    <p>Apple Health · {t.tracked}: {pending.length.toLocaleString(locale)}</p>
    <p className="notice" id="replace-activity">{t.replaceApple.replace("{source}", source === "Takeout" ? "Google Fit Takeout" : source)}
      {hasSync && ` ${t.endSync}`}</p>
    <button className="action primary" aria-describedby="replace-activity" onClick={() => onReplace(pending, persist)}>{t.importApple}</button>
    <button className="action secondary" autoFocus aria-describedby="replace-activity" onClick={onCancel}>{t.cancel}</button>
  </>;

  return <>
    <p>{t.appleFile}</p>
    <small><ShieldCheck size={17}/>{t.local}</small>
    <RememberActivity locale={locale} checked={persist} onChange={setPersist} disabled={status === "reading"}/>
    <input hidden type="file" accept=".zip,.xml" ref={file} onChange={event => {
      const input = event.currentTarget.files?.[0];
      event.currentTarget.value = "";
      if (input) void read(input);
    }}/>
    {status === "invalid" && <p className="notice" role="alert">{t.invalidApple}</p>}
    {status === "reading" ? <small role="status"><LoaderCircle className="spin"/>{t.loading}</small>
      : <button className="action primary" onClick={() => file.current?.click()}><FileUp/>{t.chooseApple}</button>}
  </>;
}
