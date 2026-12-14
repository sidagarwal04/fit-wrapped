// Requires local Chrome, ffmpeg and ffprobe. No server, accounts or activity files.
// npm exec --yes --package=puppeteer-core@26.1.0 -- sh -c 'NODE_PATH="${PATH%%:*}/.." node tests/video-export.cjs'
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { mkdtempSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { buildSync } = require("esbuild");
const puppeteer = require("puppeteer-core");

const bundle = buildSync({
  stdin: {
    contents: `export * from "./lib/artwork"; export {storyDeck} from "./lib/story-invite"`,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, globalName: "stories", platform: "browser",
}).outputFiles[0].text;

async function check(browser, mode, directory) {
  const page = await browser.newPage();
  const other = await browser.newPage();
  await page.bringToFront();
  await page.setRequestInterception(true);
  page.on("request", req => req.respond({ contentType: "text/html", body: "<title>Synthetic story</title>" }));
  await page.goto("http://localhost:3000/");
  const session = await page.createCDPSession();
  await session.send("Page.setDownloadBehavior", { behavior: "allow", downloadPath: directory });
  await page.addScriptTag({ content: bundle });
  const expected = await page.evaluate(async mode => {
    const { saveVideo, palette, storyDeck, drawStoryFrame, storyContext } = stories;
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
    if (mode === "webcodecs-webm") {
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
      }, 4).then(() => "success", error => error.name);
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
    saveVideo(deck, new AbortController().signal, p => progress.push(p), 4)
      .catch(error => { window.failure = error.stack; });
    return references;
  }, mode);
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
  const { streams: [video], frames, format } = JSON.parse(execFileSync("ffprobe", [
    "-v", "error", "-show_entries", "stream=width,height,codec_name:frame=pts_time:format=duration", "-of", "json", file,
  ]));
  assert.deepEqual([video.width, video.height], [720, 1280]);
  assert.ok(Math.abs(Number(format.duration) - 3.7) < .01, format.duration);
  if (mode.startsWith("webcodecs")) {
    assert.equal(frames.length, 111);
    assert.equal(progress.length, 112);
    frames.forEach((f,i) => assert.ok(Math.abs(f.pts_time - i/30) < .001));
  }
  const pixels = execFileSync("ffmpeg", [
    "-v", "error", "-xerror", "-i", file, "-vf", "scale=36:64", "-fps_mode", "passthrough", "-pix_fmt", "rgb24", "-f", "rawvideo", "-",
  ], { maxBuffer: 2_000_000 });
  const size = expected[0].length;
  assert.equal(pixels.length, frames.length * size);
  const checked = new Set();
  frames.forEach(({ pts_time }, i) => {
    const position = Number(pts_time) / .925;
    if (i) assert.ok(pts_time - frames[i-1].pts_time > 0 && pts_time - frames[i-1].pts_time < .21);
    if (position % 1 < .2 || position % 1 > .9) return;
    const slide = Math.floor(position);
    const error = expected[slide].reduce((sum, value, j) => sum + Math.abs(value - pixels[i * size + j]), 0) / size;
    assert.ok(error < 30, `Unexpected image at ${pts_time} s: mean RGB error ${error}`);
    checked.add(slide);
  });
  assert.equal(checked.size, 4);
  console.log(mode, video, `${frames.length} decoded frames, ${format.duration}s; hidden progress ${before.toFixed(2)} → ${after.toFixed(2)}`);
  await page.close();
  await other.close();
}

(async () => {
  const browser = await puppeteer.launch({ channel: "chrome", ignoreDefaultArgs: [
    "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows",
  ] });
  const root = mkdtempSync(join(tmpdir(), "fit-wrapped-"));
  try {
    for (const mode of ["webcodecs-mp4", "webcodecs-webm", "recorder-mp4", "recorder-webm"]) {
      await check(browser, mode, mkdtempSync(join(root, mode)));
    }
  } finally {
    await browser.close();
    rmSync(root, { recursive: true });
  }
})();
