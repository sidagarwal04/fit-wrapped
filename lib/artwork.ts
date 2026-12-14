import { drawScene, type Scene } from "./story-scenes";
import { inviteHost } from "./story-invite";
import { canvasRatio, frames, videoSize, type AspectRatio } from "./story-size";

export type StoryCard = {
  scene: Scene;
  design?: Design;
  displayName?: string;
  demoLabel?: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  stats: { label: string; value: string }[];
};

function byline(card: StoryCard, label = card.eyebrow) {
  const context = card.displayName ?? card.demoLabel;
  return context ? `${context} · ${label}` : label;
}

export function storyLabel(card: StoryCard) {
  if (card.scene.kind === "title") return card.demoLabel ? `${card.demoLabel} · ${card.title}` : card.title;
  if (card.scene.kind === "invite") return `${card.title} ${card.subtitle}. ${card.eyebrow}: ${inviteHost}`;
  return [`${byline(card)}: ${card.title} ${card.subtitle}`, ...card.stats.map(s => `${s.label}: ${s.value}`)].join(". ");
}

const ink = "#172944";
const white = "#ffffff";
const font = '"Outfit Variable", sans-serif';
const mono = '"SFMono-Regular", Consolas, monospace';
const { height } = frames["9:16"];

export const palette = [
  { name: "Cobalt", color: "#1967e8", text: white },
  { name: "Emerald", color: "#08765f", text: white },
  { name: "Coral", color: "#ff826f", text: ink },
  { name: "Sunflower", color: "#ffcf43", text: ink },
  { name: "Violet", color: "#7046d8", text: white },
  { name: "Midnight", color: ink, text: white },
  { name: "Sky", color: "#92d9ff", text: ink },
  { name: "Mint", color: "#79efc0", text: ink },
  { name: "Rose", color: "#ffafd0", text: ink },
  { name: "Tangerine", color: "#ff9b48", text: ink },
  { name: "Lilac", color: "#cebaff", text: ink },
  { name: "Lime", color: "#c6f369", text: ink },
];

type Tone = (typeof palette)[number];
type Context = CanvasRenderingContext2D;
export type Design = {
  layout: "Story" | "Poster" | "Race bib" | "Receipt";
  tone: Tone;
  photo?: HTMLImageElement;
};

function rect(c: Context, color: string, x: number, y: number, w: number, h: number, radius = 0) {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x, y, w, h, radius);
  c.fill();
}

function text(c: Context, value: string, x: number, y: number, maxWidth: number,
  size: number, weight: number, color: string, align: CanvasTextAlign = "center", family = font) {
  c.font = `${weight} ${size}px ${family}`;
  c.textAlign = align;
  c.textBaseline = "middle";
  c.fillStyle = color;
  c.fillText(value, x, y, maxWidth);
}

// Wrap prose before shrinking it. Canvas compresses unusually long individual words.
function paragraph(c: Context, value: string, center: number, maxWidth: number, maxHeight: number,
  initialSize: number, weight: number, color: string) {
  let size = initialSize;
  let lines: string[];
  const words = value.trim().split(/\s+/);
  do {
    c.font = `${weight} ${size}px ${font}`;
    lines = [];
    let line = "";
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (line && c.measureText(next).width > maxWidth) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    lines.push(line);
    if (lines.length * size * 1.12 <= maxHeight || size <= 24) break;
    size -= 4;
  } while (true);
  const step = Math.min(size * 1.12, maxHeight / lines.length);
  lines.forEach((line, i) => text(c, line, 540, center + (i - (lines.length - 1) / 2) * step,
    maxWidth, Math.min(step, size), weight, color));
}

function rings(c: Context, x: number, y: number, scale: number, dark: boolean, phase = 1) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  const colors = dark ? ["#ffdc52", "#ff7867", "#65ffc0"] : ["#1967e8", "#f44b56", "#008267"];
  const fg = dark ? white : ink;
  c.lineCap = "round";
  c.lineWidth = 72;
  colors.forEach((color, i) => {
    const radius = 306 - i * 89;
    const start = -Math.PI / 2 + i * 0.82 + (phase - 1) * (i + 1) * 0.38;
    for (const track of [true, false]) {
      c.strokeStyle = track ? fg + "32" : color;
      c.beginPath();
      c.arc(0, 0, radius, start, start + (track ? 2 * Math.PI : (5.2 - i * 0.68) * phase));
      c.stroke();
    }
  });
  c.fillStyle = fg;
  c.beginPath();
  c.moveTo(20, -70);
  c.lineTo(-48, 10);
  c.lineTo(-7, 10);
  c.lineTo(-22, 70);
  c.lineTo(49, -11);
  c.lineTo(8, -11);
  c.closePath();
  c.fill();
  c.restore();
}

function background(c: Context, { tone, photo, layout }: Design, ratio: AspectRatio) {
  const { width, height } = frames[ratio];
  c.fillStyle = tone.color;
  c.fillRect(0, 0, width, height);
  if (photo) {
    const scale = Math.max(width / photo.naturalWidth, height / photo.naturalHeight);
    const w = photo.naturalWidth * scale;
    const h = photo.naturalHeight * scale;
    c.drawImage(photo, (width - w) / 2, (height - h) / 2, w, h);
    const wide = ratio === "16:9";
    const shade = c.createLinearGradient(0, 0, wide ? width : 0, wide ? 0 : height);
    if (wide && layout === "Poster") {
      shade.addColorStop(0, "#09162bf5");
      shade.addColorStop(.5, "#09162bc9");
      shade.addColorStop(1, "#09162b0f");
    } else {
      shade.addColorStop(0, "#09162bbc");
      shade.addColorStop(0.27, "#09162b0f");
      shade.addColorStop(0.5, "#09162bc9");
      shade.addColorStop(1, "#09162bf5");
    }
    c.fillStyle = shade;
    c.fillRect(0, 0, width, height);
  }
}

function grid(c: Context, card: StoryCard, top: number, h: number, color: string, w: number) {
  const { stats } = card;
  if (card.scene.kind === "weekday" && stats.length === 1) {
    // Keep the period, including cross-year week ranges, readable at phone size.
    text(c, stats[0].value, 540, top + h * .3, w, 66, 800, color);
    paragraph(c, stats[0].label, top + h * .71, w, h * .48, 44, 550, color);
    return;
  }
  const columns = stats.length > 4 || stats.length === 3 ? 3 : Math.min(stats.length, 2);
  const rowHeight = h / Math.ceil(stats.length / columns);
  stats.forEach(({ label, value }, i) => {
    const col = i % columns;
    const row = Math.floor(i / columns);
    const cell = w / Math.min(columns, stats.length - row * columns);
    const x = 540 - w / 2 + cell * (col + 0.5);
    const y = top + rowHeight * row;
    if (col) rect(c, color + "45", x - cell / 2, y + rowHeight * 0.23, 3, rowHeight * 0.54);
    text(c, value, x, y + rowHeight * 0.4, cell - 32, Math.min(77, rowHeight * 0.46), 800, color);
    text(c, label, x, y + rowHeight * 0.75, cell - 32, Math.min(36, rowHeight * 0.25), 500, color);
  });
}

function poster(c: Context, card: StoryCard, design: Design, progress: number, ratio: AspectRatio) {
  const { tone, photo } = design;
  const fg = photo ? white : tone.text;
  const count = card.stats.length;
  const gridHeight = count === 0 ? 0 : count <= 3 ? 220 : count <= 6 ? 308 : 396;
  const wide = ratio === "16:9";
  const square = ratio === "1:1";
  const bottom = wide ? 835 - gridHeight / 2 : (square ? 1310 : 1780) - gridHeight;
  const center = Math.round((bottom - 470) / 2);
  const entrance = 1 - (1 - Math.min(1, progress * 4)) ** 3;
  c.save();
  if (square) c.translate(180, 0);
  text(c, "Fit Wrapped", square ? 0 : 540, wide || square ? 82 : 133, 620, 54, 800, fg);
  const phase = 0.18 + 0.82 * (0.82 * entrance + 0.18 * progress);
  if (wide) {
    rings(c, photo ? 1700 : 1460, photo ? 220 : 525, photo ? .42 : 1.12, fg === white, phase);
  } else if (square) {
    const radius = (bottom - 730) / 2;
    rings(c, photo ? 1060 : 540, radius + 50, photo ? .34 : radius / 342, fg === white, phase);
  } else if (photo) {
    rings(c, 830, bottom - 872, 0.54, true);
  } else {
    rings(c, 540, center, (center - 208) / 342, fg === white, phase);
  }

  if (wide) {
    c.translate(65, 118);
    c.scale(.88, .88);
  }
  c.translate(0, 55 * (1 - entrance));
  const badge = photo ? tone.color : fg;
  c.font = `700 39px ${font}`;
  const label = byline(card, card.eyebrow.toUpperCase());
  const w = Math.min(900, c.measureText(label).width + 90);
  rect(c, badge, 540 - w / 2, bottom - 650, w, 86, 43);
  text(c, label, 540, bottom - 605, w - 64, 39, 700, photo ? tone.text : tone.color);
  paragraph(c, card.title, bottom - 380, 942, 306, 160, 850, fg);
  paragraph(c, card.subtitle, bottom - 122, 876, 176, 52, 500, fg);
  if (count) {
    rect(c, fg + "1c", 65, bottom, 950, gridHeight, 48);
    grid(c, card, bottom, gridHeight, fg, 916);
  }
  c.restore();
}

function dashed(c: Context, x: number, y: number, w: number) {
  c.save();
  c.setLineDash([16, 14]);
  c.strokeStyle = ink + "80";
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x + w, y);
  c.stroke();
  c.restore();
}

function barcode(c: Context, y: number, height = 82) {
  // A decorative stripe pattern, never an encoding of personal information.
  for (let i = 0; i < 66; i++) {
    c.fillStyle = ink;
    c.fillRect(210 + i * 10, y, [7, 2, 4, 8, 3, 6, 2][(i * i + Math.floor(i / 4)) % 7], height);
  }
}

function bib(c: Context, card: StoryCard, { tone, photo }: Design, portrait: boolean) {
  const fg = photo ? white : tone.text;
  if (portrait && !photo) {
    rings(c, 982, 220, 1.82, fg === white);
    rings(c, 120, 1820, 1.4, fg === white);
  }
  c.save();
  c.translate(540, 960);
  c.rotate(-0.055);
  c.translate(-540, -960);
  const hasStats = card.stats.length > 0;
  const top = hasStats ? 370 : 520;
  const bottom = height - top;
  rect(c, ink + "38", 80, top + 22, 920, bottom - top, 42);
  rect(c, white, 80, top, 920, bottom - top, 42);
  rect(c, tone.color, 98, top + 18, 884, 158, 28);
  text(c, "FIT WRAPPED", 540, top + 100, 600, 72, 900, tone.text);
  for (const x of [144, 936]) {
    for (const y of [top + 64, bottom - 64]) {
      rect(c, "#ced6e5", x - 22, y - 22, 44, 44, 22);
      rect(c, ink, x - 14, y - 14, 28, 28, 14);
    }
  }
  text(c, byline(card, card.eyebrow.toUpperCase()), 540, top + 242, 792, 42, 700, ink);
  paragraph(c, card.title, top + 428, 810, 272, 192, 900, ink);
  paragraph(c, card.subtitle, top + 655, 766, 148, 45, 500, ink);
  if (hasStats) {
    dashed(c, 112, top + 760, 856);
    grid(c, card, top + 774, 300, ink, 860);
  }
  for (let i = 0; i < 24; i++) {
    rect(c, ink, 204 + i * 28, bottom - 82 + (i % 2) * 28, 28, 28);
  }
  c.restore();
}

function receiptHeight(card: StoryCard) {
  return card.scene.kind === "weekday" && card.stats.length === 1 ? 196 : Math.min(card.stats.length * 103, 568);
}

function receipt(c: Context, card: StoryCard, { tone, photo }: Design, ratio: AspectRatio) {
  if (ratio === "9:16" && !photo) rings(c, 1040, 1720, 2.9, tone.text === white);
  const wide = ratio === "16:9";
  const weekday = card.scene.kind === "weekday" && card.stats.length === 1;
  const statsHeight = wide ? 340 : receiptHeight(card);
  const top = wide ? 500 : 482 - statsHeight / 2;
  const bottom = height - top;
  c.fillStyle = "#fffdf6";
  c.beginPath();
  c.moveTo(120, top);
  for (let x = 120; x < 960; x += 40) {
    c.lineTo(x + 20, top + 20);
    c.lineTo(x + 40, top);
  }
  c.lineTo(960, bottom);
  for (let x = 960; x > 120; x -= 40) {
    c.lineTo(x - 20, bottom - 20);
    c.lineTo(x - 40, bottom);
  }
  c.fill();
  // Shorten the header instead of shrinking six lines of receipt text to fit a wide video.
  const compact = wide && card.stats.length > 0;
  if (compact) {
    rings(c, 253, top + 89, .13, false);
    text(c, "FIT WRAPPED", 594, top + 89, 535, 57, 900, ink, "center", mono);
  } else {
    rings(c, 540, top + 119, 0.19, false);
    text(c, "FIT WRAPPED", 540, top + 236, 700, 66, 900, ink, "center", mono);
  }
  const badge = top + (compact ? 153 : 298);
  rect(c, tone.color, 204, badge, 672, 66, 3);
  text(c, byline(card, card.eyebrow.toUpperCase()), 540, badge + 34, 624, 34, 700, tone.text, "center", mono);
  paragraph(c, card.title, top + (compact ? 294 : 478), 714, compact ? 120 : 180, 96, 800, ink);
  paragraph(c, card.subtitle, top + (compact ? 399 : 644), 696, compact ? 75 : 130, 40, 500, ink);
  const start = top + (compact ? 460 : 742);
  dashed(c, 180, start - 10, 720);
  if (weekday) {
    grid(c, card, start, statsHeight, ink, 720);
  } else if (card.stats.length) {
    const row = statsHeight / card.stats.length;
    card.stats.forEach(({ label, value }, i) => {
      const y = start + (i + 0.5) * row;
      const size = Math.min(40, row * 0.66);
      text(c, label, 186, y, 330, size, 400, ink, "left", mono);
      text(c, value, 894, y, 350, size, 700, ink, "right", mono);
    });
  }
  if (card.stats.length) dashed(c, 180, bottom - (compact ? 114 : 204), 720);
  barcode(c, bottom - (compact ? 92 : 146), compact ? 52 : 82);
}

async function context(canvas: HTMLCanvasElement, size: { width: number; height: number }) {
  canvas.width = size.width;
  canvas.height = size.height;
  const c = storyContext(canvas);
  if (!c) throw new Error("Canvas is unavailable. Try another browser to export.");
  await document.fonts?.load(`800 60px ${font}`).catch(() => []); // Fall back to the system font.
  return c;
}

export function storyContext(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d", { alpha: false });
  const scale = canvas.width / frames[canvasRatio(canvas)].width;
  c?.setTransform(scale, 0, 0, scale, 0, 0);
  return c;
}

// Studio supplies a draft override. Covers, playback and both exports use the applied design.
export function drawStoryFrame(c: Context, card: StoryCard, progress: number, design = card.design) {
  const ratio = canvasRatio(c.canvas);
  if (!design || design.layout === "Story" || card.scene.kind === "invite" || card.scene.kind === "title") {
    return drawScene(c, card, card.scene, progress, ratio);
  }
  background(c, design, ratio);
  if (design.layout === "Poster") return poster(c, card, design, progress, ratio);
  c.save();
  const portrait = ratio === "9:16";
  if (!portrait) {
    // Frame the physical paper, not the original portrait background. Leave
    // the other half of a wide frame for the user's photo or the activity rings.
    const wide = ratio === "16:9";
    const dark = design.tone.text === white;
    if (!design.photo) {
      if (wide) rings(c, 510, 510, 1.15, dark);
      else {
        rings(c, 1270, 230, 1.6, dark);
        rings(c, 90, 1350, 1.35, dark);
      }
    }
    const paperHeight = design.layout === "Race bib" ? (card.stats.length ? 1240 : 940)
      : wide ? 920 : 956 + receiptHeight(card);
    const scale = Math.min(wide ? 1 : 1.25, (wide ? 922 : 1260) / paperHeight);
    c.translate(wide ? 1400 : 720, wide ? 515 : 690);
    c.scale(scale, scale);
    c.translate(-540, -960);
  }
  if (design.layout === "Race bib") bib(c, card, design, portrait);
  else receipt(c, card, design, ratio);
  c.restore();
}

export async function renderImage(canvas: HTMLCanvasElement, card: StoryCard, design?: Design, ratio: AspectRatio = "9:16"): Promise<File> {
  const c = await context(canvas, frames[ratio]);
  drawStoryFrame(c, card, 1, design);
  return new Promise((resolve, reject) => canvas.toBlob(blob => {
    if (!blob) reject(new Error("Couldn’t create the image. Try again without a photo."));
    else resolve(new File([blob], "fit-wrapped.png", { type: "image/png" }));
  }, "image/png"));
}

export function downloadFile(file: File) {
  const link = document.createElement("a");
  link.download = file.name;
  link.href = URL.createObjectURL(file);
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  }
}

export async function saveImage(card: StoryCard, ratio: AspectRatio = "9:16"): Promise<void> {
  downloadFile(await renderImage(document.createElement("canvas"), card, undefined, ratio));
}

export async function saveVideo(cards: StoryCard[], signal: AbortSignal,
  onProgress: (fraction: number) => void, speed = 1, music = false, ratio: AspectRatio = "9:16"): Promise<void> {
  signal.throwIfAborted();
  if (!cards.length) throw new Error("Choose at least one card to record.");
  if (!Number.isFinite(speed) || speed <= 0) throw new RangeError("Invalid playback speed.");
  const { exportVideo, unsupported } = await import("./video-export");
  signal.throwIfAborted();
  if (typeof document === "undefined") throw new Error(unsupported);
  const canvas = document.createElement("canvas");
  const c = await context(canvas, videoSize(ratio));
  const { width, height } = frames[ratio];
  signal.throwIfAborted();

  const file = await exportVideo(canvas, cards.length, speed, music, signal, onProgress, (index, progress) => {
    drawStoryFrame(c, cards[index], progress);
    const w = (width - 150) / cards.length;
    const y = height - Math.round(height * .0365);
    cards.forEach((_, i) => {
      const x = 75 + i * w;
      const length = w * 0.92;
      rect(c, "#858596aa", x, y, length, 9, 5);
      if (i <= index) rect(c, white, x, y, length * (i === index ? progress : 1), 9, 5);
    });
    if (c.isContextLost?.()) throw new Error("Canvas is unavailable. Try another browser to export.");
  });
  signal.throwIfAborted();
  downloadFile(file);
  onProgress(1);
}
