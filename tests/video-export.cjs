// Requires local Chrome, ffmpeg and ffprobe. No server, accounts or activity files.
// npm exec --yes --package=puppeteer-core@26.1.0 -- sh -c 'NODE_PATH="${PATH%%:*}/.." node tests/video-export.cjs'
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { buildSync } = require("esbuild");
const puppeteer = require("puppeteer-core");
const { storySoundtrack } = require("tsx/cjs/api").require("../lib/story-music.ts", __filename);

const bundle = buildSync({
  stdin: {
    contents: `
      export * from "./lib/artwork";
      export {storyDeck} from "./lib/story-invite";
      export {default as Story} from "./app/Story";
      export {createRoot} from "react-dom/client";
      export {createElement} from "react";
      export {Input, BlobSource, MP4, WEBM} from "mediabunny";`,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, globalName: "stories", platform: "browser", jsx: "automatic", outfile: "stories.js",
}).outputFiles[0].text;

async function syntheticPage(browser) {
  const page = await browser.newPage();
  await page.setRequestInterception(true);
  page.on("request", req => req.respond({ contentType: "text/html", body: "<title>Synthetic story</title>" }));
  await page.goto("http://localhost:3000/");
  await page.addScriptTag({ content: bundle });
  return page;
}

// Exercise the actual button state while the preview is paused, not just the
// export API. Intercept the two files in memory before the browser saves them.
async function checkToggle(browser) {
  const page = await syntheticPage(browser);
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.evaluate(() => {
    const { Story, createRoot, createElement } = stories;
    const cards = [{ scene: { kind: "distance" }, title: "10 km", subtitle: "Test", eyebrow: "Synthetic", stats: [] }];
    createRoot(document.body).render(createElement(Story, { cards, locale: "en", close() {}, applyDesign() {} }));
    const createURL = URL.createObjectURL.bind(URL);
    URL.createObjectURL = file => { window.saved = file; return createURL(file); };
    document.addEventListener("click", e => { if (e.target.download) e.preventDefault(); });
  });
  const toggle = "button[aria-label=Music]";
  await page.waitForSelector(`${toggle}[aria-pressed=false]`);
  for (const enabled of [true, false]) {
    await page.click(toggle);
    await page.waitForSelector(`${toggle}[aria-pressed="${enabled}"]`);
    await page.evaluate(() => {
      window.saved = null;
      [...document.querySelectorAll("button")].find(b => b.textContent === "Save video").click();
    });
    await page.waitForFunction(() => window.saved || document.querySelector("[role=alert]"));
    const count = await page.evaluate(async () => {
      if (!window.saved) throw Error(document.querySelector("[role=alert]").textContent);
      const { Input, BlobSource, MP4, WEBM } = stories;
      const input = new Input({ source: new BlobSource(window.saved), formats: [MP4, WEBM] });
      try { return (await input.getAudioTracks()).length; } finally { input.dispose(); }
    });
    assert.equal(count, Number(enabled));
  }
  console.log("Player Music toggle: enabled and muted downloads passed");
  await page.close();
}

function checkMusic(file, duration) {
  const bytes = execFileSync("ffmpeg", [
    "-v", "error", "-xerror", "-i", file, "-map", "0:a:0", "-ac", "1", "-ar", "24000", "-f", "f32le", "-",
  ], { maxBuffer: 4_000_000 });
  const audio = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.length / 4);
  const seconds = audio.length / 24000;
  // Decoders can expose up to one extra AAC or Opus block beyond the container edit.
  assert.ok(Math.abs(seconds - duration) < .022, `${seconds}s decoded, expected ${duration}s`);
  let minCorrelation = 1, squares = 0;
  for (const { data, timestamp, sampleRate } of storySoundtrack(duration)) {
    const start = timestamp * sampleRate;
    if (data.length < 2400) continue;
    let dot = 0, referencePower = 0, power = 0;
    for (let i = 0; i < data.length; i++) {
      const value = audio[start + i] ?? 0;
      power += value ** 2;
      dot += value * data[i];
      referencePower += data[i] ** 2;
    }
    squares += power;
    // Check every quarter-second, including the resume and 22-second loop seam.
    const correlation = dot / Math.sqrt(power * referencePower);
    assert.ok(correlation > .85, `Soundtrack drift or silence at ${timestamp}s: ${correlation}`);
    minCorrelation = Math.min(minCorrelation, correlation);
  }
  const rms = Math.sqrt(squares / audio.length);
  assert.ok(rms > .01 && rms < .5);
  return { seconds, rms, minCorrelation };
}

async function check(browser, mode, directory, music, speed) {
  const page = await syntheticPage(browser);
  const other = await browser.newPage();
  await page.bringToFront();
  const session = await page.createCDPSession();
  await session.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: directory });
  const expected = await page.evaluate(async (mode, music, speed) => {
    const { saveVideo, palette, storyDeck, drawStoryFrame, storyContext } = stories;
    window.AudioContext = undefined; // Offline exports never depend on live tab audio.
    if (mode.startsWith("recorder")) window.VideoEncoder = undefined;
    else {
      if (!window.VideoEncoder) throw Error("WebCodecs unavailable");
      window.MediaRecorder = undefined;
      window.requestAnimationFrame = () => { throw Error("Export requested an animation frame"); };
    }
    if (mode === "recorder-webm") {
      const supports = MediaRecorder.isTypeSupported.bind(MediaRecorder);
      MediaRecorder.isTypeSupported = type => type.includes("webm") && supports(type);
    }
    if (mode === "webcodecs-webm" && music) {
      // Keep H.264 available: missing AAC alone must trigger the WebM/Opus fallback.
      const supports = AudioEncoder.isConfigSupported.bind(AudioEncoder);
      AudioEncoder.isConfigSupported = config => config.codec.startsWith("mp4a")
        ? Promise.resolve({ supported: false }) : supports(config);
    } else if (mode === "webcodecs-webm") {
      const supports = VideoEncoder.isConfigSupported.bind(VideoEncoder);
      VideoEncoder.isConfigSupported = config => config.codec.startsWith("avc")
        ? Promise.resolve({ supported: false }) : supports(config);
    }
    const sample = { eyebrow: "Synthetic", subtitle: "Test", stats: [] };
    const deck = storyDeck([
      { ...sample, scene: { kind: "distance" }, title: "10 km", design: { layout: "Poster", tone: palette[2] } },
      { ...sample, scene: { kind: "summary" }, title: "2026", design: { layout: "Receipt", tone: palette[0] } },
    ], "en");
    if (mode.startsWith("webcodecs")) {
      const controller = new AbortController();
      const result = await saveVideo(deck, controller.signal, p => {
        if (p > .05) controller.abort();
      }, 4, music).then(() => "success", error => error.name);
      if (result !== "AbortError") throw Error(`Unexpected cancellation: ${result}`);
    }
    const canvas = Object.assign(document.createElement("canvas"), { width: 36, height: 64 });
    const ctx = storyContext(canvas);
    const references = deck.map(card => {
      drawStoryFrame(ctx, card, .5);
      return Array.from(ctx.getImageData(0, 0, 36, 64).data).filter((_, i) => i % 4 !== 3);
    });
    window.progress = [];
    window.visibility = [];
    document.addEventListener("visibilitychange", () => visibility.push(document.visibilityState));
    saveVideo(deck, new AbortController().signal, p => progress.push(p), speed, music)
      .catch(error => { window.failure = `${error.stack}\n${error.cause?.stack ?? ""}`; });
    return references;
  }, mode, music, speed);
  const wait = async fraction => {
    await page.waitForFunction(p => window.failure || progress.at(-1) >= p, { polling: 10 }, fraction);
    assert.equal(await page.evaluate(() => window.failure), undefined);
  };
  await wait(.1);
  await other.bringToFront();
  assert.equal(await page.evaluate(() => document.hidden), true);
  const before = await page.evaluate(() => progress.at(-1));
  assert.ok(before < 1);
  // A real background tab: the recorder must wait; WebCodecs can continue.
  await new Promise(resolve => setTimeout(resolve, 1200));
  const after = await page.evaluate(() => progress.at(-1));
  if (mode.startsWith("recorder")) assert.equal(after, before);
  await page.bringToFront();
  await wait(1);
  const { visibility, progress } = await page.evaluate(() => ({ visibility, progress }));
  assert.deepEqual(visibility, ["hidden", "visible"]);
  assert.deepEqual(progress, [...progress].sort((a,b) => a-b));
  const file = join(directory, `fit-wrapped.${mode.endsWith("webm") ? "webm" : "mp4"}`);
  const probe = JSON.parse(execFileSync("ffprobe", [
    "-v", "error", "-show_entries", "stream=width,height,codec_name,codec_type:frame=pts_time,media_type:format=duration", "-of", "json", file,
  ]));
  const { streams, format } = probe;
  const video = streams.find(s => s.codec_type === "video");
  const frames = probe.frames.filter(frame => frame.media_type === "video");
  const duration = 3.7 * 4 / speed;
  const codecs = streams.filter(s => s.codec_type === "audio").map(s => s.codec_name);
  assert.deepEqual(codecs, music ? [mode.endsWith("webm") ? "opus" : "aac"] : []);
  const sound = music ? checkMusic(file, duration) : "silent";
  assert.deepEqual([video.width, video.height], [720, 1280]);
  assert.ok(Math.abs(Number(format.duration) - duration) < .01, format.duration);
  if (mode.startsWith("webcodecs")) {
    assert.equal(frames.length, Math.ceil(duration * 30));
    assert.equal(progress.length, frames.length + 1);
    frames.forEach((f,i) => assert.ok(Math.abs(f.pts_time - i/30) < .001));
  }
  const pixels = execFileSync("ffmpeg", [
    "-v", "error", "-xerror", "-i", file, "-an", "-vf", "scale=36:64", "-fps_mode", "passthrough",
    "-enc_time_base", "1:1000000", "-pix_fmt", "rgb24", "-f", "rawvideo", "-",
  ], { maxBuffer: 8_000_000 });
  const size = expected[0].length;
  assert.equal(pixels.length, frames.length * size);
  const checked = new Set();
  frames.forEach(({ pts_time }, i) => {
    const position = Number(pts_time) / (3.7 / speed);
    if (i) assert.ok(pts_time - frames[i-1].pts_time > 0 && pts_time - frames[i-1].pts_time < .21);
    if (position % 1 < .2 || position % 1 > .9) return;
    const slide = Math.floor(position);
    const error = expected[slide].reduce((sum, value, j) => sum + Math.abs(value - pixels[i * size + j]), 0) / size;
    assert.ok(error < 30, `Unexpected image at ${pts_time} s: mean RGB error ${error}`);
    checked.add(slide);
  });
  assert.equal(checked.size, 4);
  console.log(mode, speed, video.codec_name, codecs, sound, `${frames.length} decoded frames, ${format.duration}s; hidden progress ${before.toFixed(2)} → ${after.toFixed(2)}`);
  await page.close();
  await other.close();
}

(async () => {
  const browser = await puppeteer.launch({ channel: "chrome", ignoreDefaultArgs: [
    "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows",
  ] });
  const root = mkdtempSync(join(tmpdir(), "fit-wrapped-"));
  try {
    await checkToggle(browser);
    for (const [mode, speed] of [["webcodecs-mp4", .5], ["webcodecs-webm", 1.3], ["recorder-mp4", 4], ["recorder-webm", 3.7]]) {
      await check(browser, mode, mkdtempSync(join(root, mode)), true, speed);
      await check(browser, mode, mkdtempSync(join(root, mode)), false, 4);
    }
  } finally {
    await browser.close();
    rmSync(root, { recursive: true });
  }
})();
