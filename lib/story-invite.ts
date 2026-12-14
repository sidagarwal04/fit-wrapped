import { encode } from "uqr";
import type { StoryCard } from "./artwork";
import { displayName } from "./personalization";

export const inviteHost = "fit-wrapped.netlify.app";

// The two headline lines can change order to suit the language.
const invitations: Record<string, [string, string, string]> = {
  en: ["Create yours", "with Fit Wrapped", "Scan the QR code"],
  cs: ["Vytvoř si svůj přehled", "s Fit Wrapped", "Naskenuj QR kód"],
  nl: ["Maak je eigen overzicht", "met Fit Wrapped", "Scan de QR-code"],
  fr: ["Crée ton récap", "avec Fit Wrapped", "Scanne le QR code"],
  de: ["Erstelle deinen Rückblick", "mit Fit Wrapped", "Scanne den QR-Code"],
  it: ["Crea il tuo riepilogo", "con Fit Wrapped", "Scansiona il codice QR"],
  ja: ["Fit Wrapped で", "自分の記録をまとめよう", "QRコードをスキャン"],
  ko: ["Fit Wrapped로", "나만의 기록을 만들어 보세요", "QR 코드를 스캔하세요"],
  pt: ["Crie o seu resumo", "com Fit Wrapped", "Escaneie o código QR"],
  ru: ["Создай свой обзор", "с Fit Wrapped", "Отсканируй QR-код"],
  es: ["Crea tu resumen", "con Fit Wrapped", "Escanea el código QR"],
};

// The name badge, two headline lines and date ribbon read as a single title.
function titleLines(language: string, name: string, period: string): [string, string, string, string] {
  const year = /^\d{4}$/.test(period);
  switch (language) {
    case "cs": return [name ? `${name}:` : "Tvůj", "přehled", "aktivit", period];
    case "nl": return [name ? `${name},` : "Jouw", name ? "jouw sport" : "sport", "in cijfers", period];
    case "fr": return [name ? `${name},` : "Ton", name ? "ton bilan" : "bilan", "sportif", period];
    case "de": return [name ? `${name},` : "Dein", name ? "dein Sport" : "Sport", "in Zahlen", period];
    case "it": return [name ? `${name},` : "Il tuo", name ? "il tuo riepilogo" : "riepilogo", "fitness", period];
    case "ja": return [name ? `${name}さんの` : "あなたの", "フィットネス", "まとめ", year ? `${period}年` : period];
    case "ko": return [name ? `${name} 님의` : "나의", "운동 기록", "돌아보기", year ? `${period}년` : period];
    case "pt": return [name ? `${name},` : "Seu", name ? "seu resumo" : "resumo", "fitness", period];
    case "ru": return [name ? `${name},` : "Ваши", name ? "ваши итоги" : "итоги", "тренировок", period];
    case "es": return [name ? `${name},` : "Tu", name ? "tu resumen" : "resumen", "de actividad", period];
    default: return [name ? `${name}'s` : "Your", "Fitness", "Wrapped", `for ${period}`];
  }
}

// Bookend only complete wraps at playback. The summary carries the selected
// period even when sparse data changes which metric comes first.
export function storyDeck(cards: StoryCard[], locale: string): StoryCard[] {
  const summary = cards.at(-1);
  if (summary?.scene.kind !== "summary") return cards;
  const [code] = locale.toLowerCase().split(/[-_]/, 1);
  const language = Object.hasOwn(invitations, code) ? code : "en";
  const [title, subtitle, eyebrow] = invitations[language];
  const invite: StoryCard = { scene: { kind: "invite" }, title, subtitle, eyebrow, stats: [] };
  if (cards[0].scene.kind === "title") return [...cards, invite];
  const lines = titleLines(language, displayName(summary.displayName ?? ""), summary.title);
  const headline = lines.slice(0, 3).join(language === "ja" ? "" : " ");
  const intro: StoryCard = {
    scene: { kind: "title", lines }, demoLabel: summary.demoLabel,
    title: headline + (language === "en" ? " " : " · ") + lines[3],
    eyebrow: "", subtitle: "", stats: [],
  };
  return [intro, ...cards, invite];
}

let matrix: boolean[][] | undefined;
export function drawInviteCode(c: CanvasRenderingContext2D, centerX: number, centerY: number, cell: 18 | 21 = 21) {
  // Snap both the origin and module size to multiples of three so the 2/3-scale
  // player and video never antialias adjacent modules into a grid of seams.
  matrix ??= encode(`https://${inviteHost}/`, { ecc: "Q", border: 0 }).data;
  const radius = 3 * Math.round(matrix.length * cell / 2 / 3);
  c.fillStyle = "#000";
  matrix.forEach((row, y) => row.forEach((dark, x) => {
    if (dark) c.fillRect(centerX - radius + x * cell, centerY - radius + y * cell, cell, cell);
  }));
}
