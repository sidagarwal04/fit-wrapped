import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { drawStoryFrame, palette, renderImage, saveImage, saveVideo, storyContext, storyLabel, type ArtCard } from "../lib/artwork";
import { copy } from "../lib/copy";
import { highlights } from "../lib/periods";
import { personalizeCards } from "../lib/personalization";
import { demoDays, summarize, type Day } from "../lib/recap";

const card: ArtCard = {
  eyebrow: "Morning run",
  title: "10.2 km",
  subtitle: "Sunday",
  stats: [{ label: "Time", value: "57:00" }, { label: "Pace", value: "5:35/km" }],
};

function environment(t: TestContext) {
  const text: string[] = [];
  const downloads: string[] = [];
  const stop = t.mock.fn();
  const ctx = {
    setTransform: t.mock.fn(),
    scale() {}, translate() {}, rotate() {}, save() {}, restore() {}, setLineDash() {},
    beginPath() {}, closePath() {}, lineTo() {}, moveTo() {}, stroke() {}, arc() {},
    fill() {}, fillRect() {}, roundRect() {}, rect() {}, clip() {}, transform() {},
    drawImage: t.mock.fn(),
    createLinearGradient: () => ({ addColorStop() {} }),
    fillText(value: string) { text.push(value); },
    measureText(value: string) { return { width: value.length * 18 }; },
  };
  const canvas = {
    getContext: () => ctx,
    captureStream: () => ({ getTracks: () => [{ stop }] }),
    toBlob: (callback: BlobCallback) => callback(new Blob(["png"])),
  } as unknown as HTMLCanvasElement;
  const link = { download: "", click() { downloads.push(this.download); }, remove() {} };
  const document = Object.assign(new EventTarget(), {
    hidden: false,
    body: { append() {} },
    createElement: (tag: string) => tag === "canvas" ? canvas : link,
  });
  let now = 0;
  t.mock.method(performance, "now", () => now);
  t.mock.method(URL, "createObjectURL", () => "blob:artwork");
  t.mock.method(globalThis, "setTimeout", () => 0);
  const overrides = {
    document,
    Path2D: class {},
    MediaRecorder: class {
      static isTypeSupported(type: string) { return type === "video/webm;codecs=vp8"; }
      state = "inactive";
      onstop?: () => void;
      ondataavailable?: (event: { data: Blob }) => void;
      start() { this.state = "recording"; }
      stop() {
        this.state = "inactive";
        this.ondataavailable?.({ data: new Blob(["story"], { type: "video/webm" }) });
        this.onstop?.();
      }
    },
    requestAnimationFrame(callback: FrameRequestCallback) {
      return setImmediate(() => callback(now += 1000));
    },
    cancelAnimationFrame: clearImmediate,
  };
  for (const [name, value] of Object.entries(overrides)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, name, original);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  return { text, downloads, canvas, stop, document, drawImage: ctx.drawImage, setTransform: ctx.setTransform };
}

test("all layouts render only the supplied stats into a portrait PNG", async t => {
  const { canvas, text, downloads } = environment(t);
  assert.equal(new Set(palette.map(color => color.color)).size, 12);
  for (const layout of ["Poster", "Race bib", "Receipt"] as const) {
    text.length = 0;
    const file = await renderImage(canvas, { ...card, stats: card.stats.slice(1) }, { layout, tone: palette[2] });
    assert.equal(file.type, "image/png");
    assert.deepEqual([canvas.width, canvas.height], [1080, 1920]);
    assert.ok(text.includes(card.title) && text.includes(card.subtitle));
    assert.ok(text.includes("Pace") && text.includes("5:35/km"));
    assert.ok(!text.includes("Time") && !text.includes("57:00"));
  }
  await saveImage({ ...card, stats: [] });
  assert.deepEqual(downloads, ["fit-wrapped.png"]);
});

test("a local landscape photo covers the entire story and crops from the center", async t => {
  const { canvas, drawImage } = environment(t);
  const photo = { naturalWidth: 1920, naturalHeight: 960 } as HTMLImageElement;
  await renderImage(canvas, card, { layout: "Poster", tone: palette[0], photo });
  assert.deepEqual(drawImage.mock.calls[0].arguments, [photo, -1380, 0, 3840, 1920]);
});

test("sparse personal decks use the first recorded metric at cover, player and export sizes", async t => {
  const {canvas, text, setTransform} = environment(t);
  const date = "2026-04-12";
  const labels = copy("en");
  const missing = { date, steps:0, missingSteps:true };
  for (const [day, kind, value] of [
    [{date, steps:7812}, "steps", "7,812"],
    [{...missing, meters:2340}, "distance", "2.34 km"],
    [{...missing, minutes:47}, "time", "47 min"],
    [{...missing, kcal:82}, "energy", "82 kcal"],
    [{...missing, workouts:[{date, type:"Yoga", minutes:12}]}, "workouts", "1"],
  ] satisfies [Day, string, string][]) {
    const { cards } = highlights(summarize([day])!, "2026", "en", labels);
    const first = cards[0];
    assert.equal(first.scene.kind, kind);
    assert.equal(first.title, value);
    assert.ok(storyLabel(first).startsWith(`2026: ${value} ${first.subtitle}`));
    if (kind !== "steps") assert.deepEqual(cards.map(c => c.scene.kind), [kind, "summary"]);
    text.length = 0;
    await renderImage(canvas, first);
    const still = text.splice(0);
    assert.ok(still.includes(value));
    for (const scale of [1/3, 2/3]) {
      canvas.width = 1080 * scale;
      canvas.height = 1920 * scale;
      drawStoryFrame(storyContext(canvas)!, first, 1);
      assert.deepEqual(setTransform.mock.calls.at(-1)?.arguments, [scale,0,0,scale,0,0]);
      assert.deepEqual(text.splice(0), still);
    }
    await saveVideo(cards, new AbortController().signal, () => {});
    assert.deepEqual(text.slice(0,still.length), still);
  }
});

test("every metric scene keeps the same headline and selected stats in PNG and video", async t => {
  const {canvas, text, downloads} = environment(t);
  const recap = summarize(demoDays())!;
  const {cards} = highlights(recap, "2026", "en", copy("en"));
  const energy = highlights(summarize([{date:"2026-03-01", steps:0, missingSteps:true, kcal:78}])!, "2026", "en", copy("en"));
  assert.equal(energy.cards[0].scene?.kind, "energy");
  const scenes = [...cards, energy.cards[0]];
  for (const scene of scenes) {
    text.length = 0;
    await renderImage(canvas, scene);
    assert.ok(text.includes(scene.title));
    assert.ok(text.includes(scene.subtitle) || text.includes(scene.subtitle.toUpperCase()));
    for (const stat of scene.stats) assert.ok(text.includes(stat.value) && text.includes(stat.label));
  }
  text.length = 0;
  await saveVideo(scenes, new AbortController().signal, () => {});
  for (const scene of scenes) assert.ok(text.includes(scene.title));
  assert.deepEqual(downloads, ["fit-wrapped.webm"]);
});

test("video chooses a supported format, renders each card, and releases the stream", async t => {
  const { downloads, canvas, text, stop } = environment(t);
  const progress: number[] = [];
  await saveVideo([card, { ...card, title: "5 km" }], new AbortController().signal, p => progress.push(p));
  assert.deepEqual([canvas.width, canvas.height], [720, 1280]);
  assert.ok(text.indexOf(card.title) >= 0 && text.indexOf("5 km") > text.indexOf(card.title));
  assert.equal(progress[0], 0);
  assert.equal(progress.at(-1), 1);
  assert.deepEqual(progress, [...progress].sort((a, b) => a - b));
  assert.deepEqual(downloads, ["fit-wrapped.webm"]);
  assert.equal(stop.mock.callCount(), 1);
});

test("cancellation stops recording without downloading partial video", async t => {
  const { downloads, stop } = environment(t);
  const controller = new AbortController();
  await assert.rejects(saveVideo([card], controller.signal, p => {
    if (p > 0) controller.abort();
  }), { name: "AbortError" });
  assert.deepEqual(downloads, []);
  assert.equal(stop.mock.callCount(), 1);
});

test("the recorder does not silently skip slides when the tab is hidden", async t => {
  const { document, downloads, stop } = environment(t);
  await assert.rejects(saveVideo([card], new AbortController().signal, () => {
    document.hidden = true;
    document.dispatchEvent(new Event("visibilitychange"));
  }), /Keep this tab visible/);
  assert.deepEqual(downloads, []);
  assert.equal(stop.mock.callCount(), 1);
});

test("unsupported and empty video exports reject with an actionable message", async () => {
  const signal = new AbortController().signal;
  await assert.rejects(saveVideo([], signal, () => {}), /at least one card/);
  await assert.rejects(saveVideo([card], signal, () => {}), /Save an image/);
  await assert.rejects(saveVideo([card], AbortSignal.abort(), () => {}), { name: "AbortError" });
});

test("a chosen name survives every illustrated scene, alternate studio layout and video", async t => {
  const { canvas, text } = environment(t);
  const { cards } = highlights(summarize(demoDays())!, "2026", "en", copy("en"));
  const energy = summarize([{date:"2026-03-01", steps:0, missingSteps:true, kcal:78}])!;
  const name = "Zoë · 李";
  const named = personalizeCards([...cards, highlights(energy, "2026", "en", copy("en")).cards[0]], name);
  const hasName = () => text.splice(0).some(value => value.replaceAll("\u00a0", " ").includes(name));
  for (const card of named) {
    drawStoryFrame(storyContext(canvas)!, card, 0.5);
    assert.ok(hasName(), card.scene.kind);
    await renderImage(canvas, card);
    if (card.scene.kind === "best") assert.ok(text.includes(copy("en").best));
    assert.ok(hasName(), card.scene.kind);
  }
  for (const layout of ["Poster", "Race bib", "Receipt"] as const) {
    await renderImage(canvas, { ...named[0], stats: [] }, { layout, tone: palette[0] });
    assert.ok(hasName(), layout);
  }
  await saveVideo(named, new AbortController().signal, () => {});
  assert.ok(hasName());
  await renderImage(canvas, cards[0]);
  assert.ok(!hasName());
});
