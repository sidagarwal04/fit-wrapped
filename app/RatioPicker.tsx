import { useId } from "react";
import { ratios, type AspectRatio } from "../lib/story-size";

const labels: Record<string, string> = {
  en: "Aspect ratio", cs: "Poměr stran", nl: "Beeldverhouding", fr: "Format d’image",
  de: "Seitenverhältnis", it: "Proporzioni", ja: "縦横比", ko: "화면 비율",
  pt: "Proporção", ru: "Соотношение сторон", es: "Relación de aspecto",
};

export type RatioProps = {
  locale: string;
  ratio: AspectRatio;
  onRatioChange: (ratio: AspectRatio) => void;
};

export default function RatioPicker({ locale, ratio, onRatioChange, disabled }: RatioProps & { disabled?: boolean }) {
  const name = useId();
  const label = labels[locale.toLowerCase().split(/[-_]/)[0]] ?? labels.en;
  return <fieldset className="fw-ratios" aria-label={label} disabled={disabled}
    onKeyDown={event => {
      // Native arrow-key selection must not also advance the story.
      if (event.key.startsWith("Arrow")) event.stopPropagation();
    }}>
    {ratios.map(value => <label key={value}>
      <input type="radio" name={name} value={value} checked={value === ratio} onChange={() => onRatioChange(value)} />
      <span><i aria-hidden="true" />{value}</span>
    </label>)}
  </fieldset>;
}
