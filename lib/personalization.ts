import type { Design, StoryCard } from "./artwork";

const labels: Record<string, [string, string]> = {
  en: ["Name (optional)", "Appears on shared cards."],
  cs: ["Jméno (nepovinné)", "Zobrazí se na sdílených kartách."],
  nl: ["Naam (optioneel)", "Komt op gedeelde kaarten."],
  fr: ["Nom (facultatif)", "Visible sur les cartes partagées."],
  de: ["Name (optional)", "Auf geteilten Karten sichtbar."],
  it: ["Nome (facoltativo)", "Visibile sulle schede condivise."],
  ja: ["名前（任意）", "共有するカードに表示されます。"],
  ko: ["이름 (선택)", "공유하는 카드에 표시됩니다."],
  pt: ["Nome (opcional)", "Aparece nos cartões compartilhados."],
  ru: ["Имя (необязательно)", "Будет видно на карточках при публикации."],
  es: ["Nombre (opcional)", "Aparece en las tarjetas compartidas."],
};

export function nameLabels(locale: string) {
  const language = locale.toLowerCase().split(/[-_]/, 1)[0];
  return Object.hasOwn(labels, language) ? labels[language] : labels.en;
}

// Count visible characters, not UTF-16 units, so a family emoji or combining mark stays intact.
const segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter() : undefined;
const maxLength = 20;
export function limitName(value: string) {
  if (!segmenter) return Array.from(value).slice(0, maxLength).join("");
  let count = 0;
  for (const part of segmenter.segment(value)) {
    if (++count > maxLength) return value.slice(0, part.index);
  }
  return value;
}

export function displayName(value: string) {
  const name = value.normalize().replace(/\s+/gu, " ").replace(/[\p{Cc}\p{Bidi_Control}\u200b]/gu, "").trim();
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(name) ? limitName(name).trimEnd() : "";
}

export function personalizeCards(cards: StoryCard[], name: string, design?: Design): StoryCard[] {
  if (!name && !design) return cards;
  return cards.map(card => ({ ...card, ...(name && { displayName: name }), ...(design && { design }) }));
}

// Build the dashboard cover and player together from the same illustrated deck.
export function personalWrap(highlights: StoryCard[], input: string, design?: Design) {
  const name = displayName(input);
  const cards = personalizeCards(highlights, name, design);
  return { name, cover: cards[0], cards };
}
