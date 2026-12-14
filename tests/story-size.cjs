// Synthetic local Chrome check, no server or accounts. Requires ffmpeg and ffprobe.
// npm exec --yes --package=puppeteer-core@26.1.0 --package=jsqr@1.4.0 -- sh -c 'NODE_PATH="${PATH%%:*}/.." node tests/story-size.cjs'
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { buildSync } = require("esbuild");
const puppeteer = require("puppeteer-core");
const jsQR = require("jsqr");

const bundle = buildSync({
  stdin: {
    resolveDir: process.cwd(), loader: "tsx",
    contents: `
      import "@fontsource-variable/outfit/index.css";
      import "./app/style.css";
      import { createRoot } from "react-dom/client";
      import Story from "./app/Story";
      import { copy } from "./lib/copy";
      import { highlights } from "./lib/periods";
      import { demoDays, summarize } from "./lib/recap";
      import { storyDeck } from "./lib/story-invite";
      export * from "./lib/artwork";
      const cards = highlights(summarize(demoDays()), "2026", "en", copy("en")).cards;
      export const deck = storyDeck(cards, "en");
      createRoot(document.body).render(<Story cards={cards} locale="en" close={()=>{}} applyDesign={()=>{}}/>);
    `,
  },
  bundle: true, outdir: "out", write: false, jsx: "automatic", loader: { ".woff2": "dataurl" },
  globalName: "stories", platform: "browser", define: { "process.env.NODE_ENV": '"production"' },
}).outputFiles;

async function preview(page) {
  await page.setViewport({ width: 375, height: 667 });
  await page.waitForSelector('.fw-player[open] input[value="9:16"]');
  await page.focus('.fw-player input[value="9:16"]');
  await page.keyboard.press("ArrowRight");
  await page.waitForSelector('.fw-preview[data-ratio="16:9"]');
  assert.match(await page.$eval(".fw-tools .kicker", el => el.textContent), /1\//);
  await page.click('[aria-label="Next"]');
  await page.waitForSelector(".fw-exports .primary");
  await page.click(".fw-exports .primary");
  const studio = "dialog:not(.fw-player)[open]";
  await page.waitForSelector(`${studio} input[value="16:9"]:checked`);
  for (const [width, height] of [[375,667], [844,390], [1280,800]]) {
    await page.setViewport({ width, height });
    for (const ratio of ["9:16", "16:9", "1:1"]) {
      await page.click(`${studio} input[value="${ratio}"]`);
      await page.waitForSelector(`${studio} button:has(.lucide-download):enabled`);
      for (const selector of [studio, ".fw-player"]) {
        const bounds = await page.$eval(selector, el => {
          const box = el.querySelector("canvas").getBoundingClientRect();
          return { aspect: box.width / box.height, overflow: el.scrollWidth - el.clientWidth, width: box.width };
        });
        const [w,h] = ratio.split(":").map(Number);
        assert.ok(Math.abs(bounds.aspect - w / h) < .001 && bounds.overflow <= 1 && bounds.width > 100, JSON.stringify(bounds));
      }
    }
  }
  await page.click(`${studio} button:has(.lucide-download)`);
  assert.deepEqual(await pngSize(page), [1440, 1440]);
  await page.keyboard.press("Escape");
  await page.waitForSelector('.fw-player input[value="1:1"]:checked');
  await page.focus('.fw-speed input');
  await page.keyboard.press("End");
}

async function contactSheet(page) {
  const url = await page.evaluate(async () => {
    const { deck, renderImage } = stories;
    const sheet = document.createElement("canvas");
    const sample = [deck[0], deck[1], deck.at(-2), deck.at(-1)];
    sheet.width = 994;
    sheet.height = 1192;
    const pen = sheet.getContext("2d");
    pen.imageSmoothingQuality = "high";
    pen.fillStyle = "#f6f8fc";
    pen.fillRect(0, 0, sheet.width, sheet.height);
    const canvas = document.createElement("canvas");
    for (const [ratio, x] of [["9:16",8], ["16:9",178], ["1:1",698]]) {
      for (const [i, card] of sample.entries()) {
        await renderImage(canvas, card, undefined, ratio);
        pen.drawImage(canvas, x, i*296+8, 288*canvas.width/canvas.height, 288);
      }
    }
    return sheet.toDataURL();
  });
  writeFileSync(process.env.FIT_PREVIEW, Buffer.from(url.split(",")[1], "base64"));
}

async function pngSize(page) {
  await page.waitForFunction(() => window.savedPNG);
  return page.evaluate(async () => {
    const bitmap = await createImageBitmap(window.savedPNG);
    window.savedPNG = null;
    return [bitmap.width, bitmap.height];
  });
}

async function verify(page, root, ratio, format, width, height) {
  const folder = mkdtempSync(join(root, format));
  const session = await page.createCDPSession();
  await session.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: folder });
  await page.click(`.fw-player input[value="${ratio}"]`);
  await page.click(".fw-exports button:has(.lucide-download)");
  const still = await pngSize(page);
  assert.deepEqual(still, [width*1.5, height*1.5]);
  await page.click(".fw-exports button:has(.lucide-film)");
  await page.waitForSelector(".fw-ratios:disabled");
  await page.waitForSelector(".fw-exports button:has(.lucide-film)");
  assert.equal(await page.$(".fw-player [role=alert]"), null);
  const file = join(folder, `fit-wrapped.${format}`);
  const probe = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_entries",
    "stream=width,height,codec_name:format=duration", "-of", "json", file]));
  const info = probe.streams[0];
  assert.deepEqual([info.width, info.height], [width, height]);
  const duration = await page.evaluate(() => stories.deck.length * 3.7 / 4);
  assert.ok(Math.abs(Number(probe.format.duration) - duration) < .02);
  const rgba = execFileSync("ffmpeg", ["-v", "error", "-ss", String(duration - .4), "-i", file, "-frames:v", "1",
    "-pix_fmt", "rgba", "-f", "rawvideo", "-"], { maxBuffer: width*height*4 + 1024 });
  assert.equal(jsQR(new Uint8ClampedArray(rgba), width, height)?.data, "https://fit-wrapped.netlify.app/");
  console.log(ratio, format, info, "PNG", still, "decoded QR");
  await session.detach();
}

(async () => {
  const browser = await puppeteer.launch({ channel: "chrome" });
  const root = mkdtempSync(join(tmpdir(), "fit-sizes-"));
  try {
    // Encoder support is cached per page. Isolate the simulated VP9-only browser.
    for (const format of ["mp4", "webm"]) {
      const page = await browser.newPage();
      await page.emulateMediaFeatures([{ name:"prefers-reduced-motion", value:"reduce" }]);
      await page.setRequestInterception(true);
      page.on("request", req => req.respond({ contentType:"text/html", body:"<!doctype html><title>Synthetic story</title><body></body>" }));
      await page.goto("http://localhost:3000/");
      for (const file of bundle) {
        if (file.path.endsWith(".css")) await page.addStyleTag({ content:file.text });
        else await page.addScriptTag({ content:file.text });
      }
      await page.evaluate(format => {
        document.addEventListener("click", e => {
          if (e.target.download?.endsWith(".png")) e.preventDefault();
        });
        const create = URL.createObjectURL.bind(URL);
        URL.createObjectURL = file => {
          if (file.type === "image/png") window.savedPNG = file;
          return create(file);
        };
        if (format === "webm") {
          const supports = VideoEncoder.isConfigSupported.bind(VideoEncoder);
          VideoEncoder.isConfigSupported = config => config.codec.startsWith("avc")
            ? Promise.resolve({ supported:false }) : supports(config);
        }
      }, format);
      if (format === "mp4" && process.env.FIT_PREVIEW) await contactSheet(page);
      await preview(page);
      for (const [ratio, w, h] of [["9:16",720,1280], ["16:9",1280,720], ["1:1",960,960]]) {
        await verify(page, root, ratio, format, w, h);
      }
      await page.close();
    }
  } finally {
    await browser.close();
    rmSync(root, { recursive:true });
  }
})();
