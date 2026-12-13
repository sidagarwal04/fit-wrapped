import { useId } from "react";
import { copy } from "../lib/copy";
import { privacyCopy } from "./privacy-copy";

export default function RememberActivity({ locale, combined, checked, onChange, disabled }: {
  locale: string;
  combined?: boolean;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const t = privacyCopy(locale);
  return <div className="remember-activity">
    <label>
      <input type="checkbox" checked={checked} disabled={disabled} aria-describedby={id}
        onChange={event => onChange(event.currentTarget.checked)}/>
      {combined ? t.combined : t.remember}
    </label>
    <small id={id}>{copy(locale).sessionInfo}</small>
  </div>;
}
