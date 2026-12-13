import { encode } from "uqr";
import type { ArtCard } from "./artwork";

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

// Append only at playback, after personalization. Covers, metrics and matchups stay untouched.
export function storyDeck(cards: ArtCard[], locale: string): ArtCard[] {
  if (cards.at(-1)?.scene.kind !== "summary") return cards;
  const language = locale.toLowerCase().split(/[-_]/, 1)[0];
  const [title, subtitle, eyebrow] = Object.hasOwn(invitations, language) ? invitations[language] : invitations.en;
  return [...cards, { scene: { kind: "invite" }, title, subtitle, eyebrow, stats: [] }];
}

let matrix: boolean[][] | undefined;
export function drawInviteCode(c: CanvasRenderingContext2D, centerX: number, centerY: number) {
  // Snap both the origin and module size to multiples of three so the 2/3-scale
  // player and video never antialias adjacent modules into a grid of seams.
  matrix ??= encode(`https://${inviteHost}/`, { ecc: "Q", border: 0 }).data;
  const cell = 21;
  const radius = 3 * Math.round(matrix.length * cell / 2 / 3);
  c.fillStyle = "#000";
  matrix.forEach((row, y) => row.forEach((dark, x) => {
    if (dark) c.fillRect(centerX - radius + x * cell, centerY - radius + y * cell, cell, cell);
  }));
}
