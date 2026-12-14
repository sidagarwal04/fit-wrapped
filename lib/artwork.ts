import { drawScene, type Scene } from "./story-scenes";
import { inviteHost } from "./story-invite";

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
const width = 1080;
const height = 1920;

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

function background(c: Context, { tone, photo }: Design) {
  c.fillStyle = tone.color;
  c.fillRect(0, 0, width, height);
  if (photo) {
    const scale = Math.max(width / photo.naturalWidth, height / photo.naturalHeight);
    const w = photo.naturalWidth * scale;
    const h = photo.naturalHeight * scale;
    c.drawImage(photo, (width - w) / 2, (height - h) / 2, w, h);
    const shade = c.createLinearGradient(0, 0, 0, height);
    shade.addColorStop(0, "#09162bbc");
    shade.addColorStop(0.27, "#09162b0f");
    shade.addColorStop(0.5, "#09162bc9");
    shade.addColorStop(1, "#09162bf5");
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

function poster(c: Context, card: StoryCard, design: Design, progress = 1) {
  const { tone, photo } = design;
  const fg = photo ? white : tone.text;
  const count = card.stats.length;
  const gridHeight = count === 0 ? 0 : count <= 3 ? 220 : count <= 6 ? 308 : 396;
  const bottom = 1780 - gridHeight;
  const center = Math.round((bottom - 470) / 2);
  const entrance = 1 - (1 - Math.min(1, progress * 4)) ** 3;
  text(c, "Fit Wrapped", 540, 133, 620, 54, 800, fg);
  if (photo) {
    rings(c, 830, bottom - 872, 0.54, true);
  } else {
    rings(c, 540, center, (center - 208) / 342, fg === white, 0.18 + 0.82 * (0.82 * entrance + 0.18 * progress));
  }

  c.save();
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

function barcode(c: Context, y: number) {
  // A decorative stripe pattern, never an encoding of personal information.
  for (let i = 0; i < 66; i++) {
    c.fillStyle = ink;
    c.fillRect(210 + i * 10, y, [7, 2, 4, 8, 3, 6, 2][(i * i + Math.floor(i / 4)) % 7], 82);
  }
}

function bib(c: Context, card: StoryCard, { tone, photo }: Design) {
  const fg = photo ? white : tone.text;
  if (!photo) {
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

function receipt(c: Context, card: StoryCard, { tone, photo }: Design) {
  if (!photo) rings(c, 1040, 1720, 2.9, tone.text === white);
  const weekday = card.scene.kind === "weekday" && card.stats.length === 1;
  const statsHeight = weekday ? 196 : Math.min(card.stats.length * 103, 568);
  const top = 482 - statsHeight / 2;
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
  rings(c, 540, top + 119, 0.19, false);
  text(c, "FIT WRAPPED", 540, top + 236, 700, 66, 900, ink, "center", mono);
  rect(c, tone.color, 204, top + 298, 672, 66, 3);
  text(c, byline(card, card.eyebrow.toUpperCase()), 540, top + 332, 624, 34, 700, tone.text, "center", mono);
  paragraph(c, card.title, top + 478, 714, 180, 96, 800, ink);
  paragraph(c, card.subtitle, top + 644, 696, 130, 40, 500, ink);
  dashed(c, 180, top + 732, 720);
  if (weekday) {
    grid(c, card, top + 742, statsHeight, ink, 720);
  } else if (card.stats.length) {
    const row = statsHeight / card.stats.length;
    card.stats.forEach(({ label, value }, i) => {
      const y = top + 742 + (i + 0.5) * row;
      const size = Math.min(40, row * 0.66);
      text(c, label, 186, y, 330, size, 400, ink, "left", mono);
      text(c, value, 894, y, 350, size, 700, ink, "right", mono);
    });
  }
  if (card.stats.length) dashed(c, 180, bottom - 204, 720);
  barcode(c, bottom - 146);
}

async function context(canvas: HTMLCanvasElement, scale = 1) {
  canvas.width = width * scale;
  canvas.height = height * scale;
  const c = storyContext(canvas);
  if (!c) throw new Error("Canvas is unavailable. Try another browser to export.");
  await document.fonts?.load(`800 60px ${font}`).catch(() => []); // Fall back to the system font.
  return c;
}

export function storyContext(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d", { alpha: false });
  c?.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  return c;
}

// Studio supplies a draft override. Covers, playback and both exports use the applied design.
export function drawStoryFrame(c: Context, card: StoryCard, progress: number, design = card.design) {
  if (!design || design.layout === "Story" || card.scene.kind === "invite" || card.scene.kind === "title") {
    return drawScene(c, card, card.scene, progress);
  }
  background(c, design);
  if (design.layout === "Race bib") bib(c, card, design);
  else if (design.layout === "Receipt") receipt(c, card, design);
  else poster(c, card, design, progress);
}

export async function renderImage(canvas: HTMLCanvasElement, card: StoryCard, design?: Design): Promise<File> {
  const c = await context(canvas);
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

export async function saveImage(card: StoryCard): Promise<void> {
  downloadFile(await renderImage(document.createElement("canvas"), card));
}

const unsupported = "This browser can’t record a story video. Save an image or try a newer browser.";

function recorderFor(stream: MediaStream) {
  const formats = ["video/mp4;codecs=avc1.42E01F", "video/mp4", "video/webm;codecs=vp9",
    "video/webm;codecs=vp8", "video/webm"];
  for (const mimeType of formats) {
    if (!MediaRecorder.isTypeSupported(mimeType)) continue;
    try {
      return new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_000_000 });
    } catch {
      // Some browsers advertise the container without a usable encoder.
    }
  }
  throw new Error(unsupported);
}

export async function saveVideo(cards: StoryCard[], signal: AbortSignal,
  onProgress: (fraction: number) => void, speed = 1): Promise<void> {
  signal.throwIfAborted();
  if (!cards.length) throw new Error("Choose at least one card to record.");
  if (!Number.isFinite(speed) || speed <= 0) throw new RangeError("Invalid playback speed.");
  if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) throw new Error(unsupported);
  const canvas = document.createElement("canvas");
  if (!canvas.captureStream) throw new Error(unsupported);
  const c = await context(canvas, 2 / 3);
  signal.throwIfAborted();

  const seconds = 3.7 / speed;
  const fps = 30;
  function frame(index: number, progress: number) {
    drawStoryFrame(c, cards[index], progress);
    const w = 930 / cards.length;
    cards.forEach((_, i) => {
      const x = 75 + i * w;
      const length = w * 0.92;
      rect(c, "#858596aa", x, 1850, length, 9, 5);
      if (i <= index) rect(c, white, x, 1850, length * (i === index ? progress : 1), 9, 5);
    });
  }

  frame(0, 0);
  const stream = canvas.captureStream(fps);
  try {
    const recorder = recorderFor(stream);
    const chunks: Blob[] = [];
    const failed = "Video recording failed. Close other apps and try again, or save a PNG.";
    const listeners = new AbortController();
    let animation = 0;
    try {
      await new Promise<void>((resolve, reject) => {
        let finished = false;
        let lastFrame = 0;
        function checkVisibility() {
          if (document.hidden) reject(new Error("Recording interrupted. Keep this tab visible while exporting."));
        }
        if (document.hidden) return checkVisibility();
        signal.addEventListener("abort", () => reject(signal.reason), { signal: listeners.signal });
        document.addEventListener("visibilitychange", checkVisibility, { signal: listeners.signal });
        recorder.ondataavailable = event => {
          if (event.data.size) chunks.push(event.data);
        };
        recorder.onerror = () => reject(new Error(failed));
        recorder.onstop = () => finished ? resolve() : reject(new Error(failed));
        try {
          recorder.start();
        } catch {
          reject(new Error(failed));
          return;
        }
        const start = performance.now();
        onProgress(0);
        function tick(now: number) {
          try {
            const frameNumber = Math.floor((now - start) * fps / 1000);
            const elapsed = frameNumber / (seconds * fps);
            if (elapsed >= cards.length) {
              finished = true;
              recorder.stop();
              return;
            }
            if (frameNumber > lastFrame) {
              const index = Math.floor(elapsed);
              frame(index, elapsed - index);
              onProgress(elapsed / cards.length);
              lastFrame = frameNumber;
            }
            animation = requestAnimationFrame(tick);
          } catch (error) {
            reject(error);
          }
        }
        animation = requestAnimationFrame(tick);
      });
    } finally {
      cancelAnimationFrame(animation);
      listeners.abort();
      if (recorder.state !== "inactive") recorder.stop();
    }
    signal.throwIfAborted();
    if (!chunks.length) throw new Error(failed);
    const type = (chunks[0].type || recorder.mimeType).split(";")[0];
    const extension = type === "video/mp4" ? "mp4" : "webm";
    downloadFile(new File(chunks, `fit-wrapped.${extension}`, { type }));
    onProgress(1);
  } finally {
    stream.getTracks().forEach(track => track.stop());
  }
}
