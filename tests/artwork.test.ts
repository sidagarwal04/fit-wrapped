import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { BlobSource, BufferTarget, EncodedPacket, EncodedPacketSink, EncodedVideoPacketSource, Input, Output, WEBM, WebMOutputFormat } from "mediabunny";
import { encode } from "uqr";
import { drawStoryFrame, palette, renderImage, saveImage, saveVideo, storyContext, storyLabel, type StoryCard } from "../lib/artwork";
import { copy, languages } from "../lib/copy";
import { highlights, periods } from "../lib/periods";
import { personalWrap, personalizeCards } from "../lib/personalization";
import { DAY, demoDays, iso, summarize, type Day } from "../lib/recap";
import { storyDeck } from "../lib/story-invite";
import { frames, ratios, videoSize } from "../lib/story-size";

const card: StoryCard = {
  scene: { kind: "distance" },
  design: { layout: "Poster", tone: palette[0] },
  eyebrow: "Morning run",
  title: "10.2 km",
  subtitle: "Sunday",
  stats: [{ label: "Time", value: "57:00" }, { label: "Pace", value: "5:35/km" }],
};

// Real container and timestamps, synthetic VP8 payloads. The browser check
// separately decodes actual canvas recordings.
async function recording(ms: number) {
  const target = new BufferTarget();
  const output = new Output({ target, format: new WebMOutputFormat() });
  const source = new EncodedVideoPacketSource("vp8");
  output.addVideoTrack(source);
  await output.start();
  for (let i = 0; i < ms * 30 / 1000; i++) {
    const packet = new EncodedPacket(new Uint8Array([0, 0, 0, 157, 1, 42, 208, 2, 0, 5]), "key", i / 30, 1 / 30);
    await source.add(packet, { decoderConfig: { codec: "vp8", codedWidth: 720, codedHeight: 1280 } });
  }
  await output.finalize();
  return new Blob([target.buffer!], { type: "video/webm" });
}

function environment(t: TestContext, frameMs = 50) {
  const text: string[] = [];
  const labels: {value:string; x:number; y:number; align:string}[] = [];
  const paths: string[] = [];
  const moves: number[][] = [];
  const downloads: string[] = [];
  const files: Blob[] = [];
  const backgrounds: string[] = [];
  const stop = t.mock.fn();
  const ctx = {
    get canvas() { return canvas; },
    setTransform: t.mock.fn(),
    scale() {}, translate(x:number, y:number) { moves.push([x,y]); }, rotate() {}, save() {}, restore() {}, setLineDash() {},
    beginPath() {}, closePath() {}, lineTo() {}, moveTo() {}, stroke() {}, arc() {},
    fill(path?: {d:string}) { if (path) paths.push(path.d); },
    fillStyle: "",
    fillRect(x:number, y:number, w:number, h:number) {
      if (!x && !y && w === 1080 && h === 1920 && typeof this.fillStyle === "string") backgrounds.push(this.fillStyle);
    },
    roundRect() {}, rect() {}, clip() {}, transform() {},
    drawImage: t.mock.fn(),
    createLinearGradient: () => ({ addColorStop() {} }),
    textAlign: "",
    fillText(value: string, x:number, y:number) { text.push(value); labels.push({value,x,y,align:this.textAlign}); },
    measureText(value: string) { return { width: value.length * 18 }; },
  };
  const canvas = {
    getContext: () => ctx,
    captureStream: () => {
      const track = Object.assign(new EventTarget(), { stop });
      return { getTracks: () => [track] };
    },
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
  t.mock.method(URL, "createObjectURL", (file: Blob) => { files.push(file); return "blob:artwork"; });
  t.mock.method(globalThis, "setTimeout", () => 0);
  const capture = { limit: Infinity };
  const overrides = {
    document,
    VideoEncoder: undefined,
    AudioEncoder: undefined,
    Path2D: class { constructor(readonly d:string) {} },
    MediaRecorder: class {
      static isTypeSupported(type: string) { return type === "video/webm;codecs=vp8"; }
      state = "inactive";
      onstop?: () => void;
      ondataavailable?: (event: { data: Blob }) => void;
      began = 0;
      start() { this.state = "recording"; this.began = now; }
      async stop() {
        this.state = "inactive";
        if (this.began !== now) this.ondataavailable?.({ data: await recording(Math.min(capture.limit, now - this.began)) });
        this.onstop?.();
      }
    },
    requestAnimationFrame(callback: FrameRequestCallback) {
      return setImmediate(() => callback(now += frameMs));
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
  function visibility(hidden: boolean) {
    document.hidden = hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  }
  return { text, labels, paths, moves, downloads, files, capture, backgrounds, canvas, stop, document, visibility,
    advance: (ms: number) => { now += ms; }, drawImage: ctx.drawImage, setTransform: ctx.setTransform };
}

// Observe fills, not Path2D construction: the scene renderer caches its outlines.
const shoe = "M24 339 L83 130";
const logo = "M12 11 25 15";

test("localized title and invitation bookend personal and demo highlights exactly once", () => {
  const recap = summarize(demoDays())!;
  for (const locale of Object.keys(languages)) {
    const t = copy(locale);
    const { cards } = highlights(recap, "2026", locale, t);
    const personal = personalWrap(cards, "Alex", {layout:"Receipt", tone:palette[2]});
    const deck = storyDeck(personal.cards, locale);
    assert.equal(deck.length, 12);
    assert.equal(deck[0].scene.kind, "title");
    assert.equal(deck[0].design, undefined);
    assert.deepEqual(deck[0].stats, []);
    assert.match(storyLabel(deck[0]), /Alex.*2026/);
    assert.equal(deck[1], personal.cover);
    assert.deepEqual(deck.slice(1, -1), personal.cards);
    assert.equal(deck.at(-2), personal.cards.at(-1));
    assert.equal(deck.at(-2)?.scene.kind, "summary");
    const demo = storyDeck(cards.map(c => ({ ...c, demoLabel: t.sample })), locale);
    assert.equal(demo[0].scene.kind, "title");
    assert.equal(demo[0].demoLabel, t.sample);
    assert.equal(storyLabel(demo[0]), `${t.sample} · ${storyDeck(cards, locale)[0].title}`);
    if (locale !== "en") {
      assert.doesNotMatch(deck[0].title, /Fitness Wrapped|'s/);
      assert.doesNotMatch(demo[0].title, /Your Fitness Wrapped/);
    }
    const invite = deck.at(-1)!;
    assert.equal(invite.scene.kind, "invite");
    assert.deepEqual(demo.at(-1), invite);
    assert.equal(demo.length, deck.length);
    assert.equal(storyDeck(deck, locale), deck);
    assert.deepEqual(storyDeck(deck.slice(0, -1), locale), deck);
    assert.match(storyLabel(invite), /Fit Wrapped.*fit-wrapped\.netlify\.app/);
    if (locale !== "en") assert.doesNotMatch(storyLabel(invite), /Create yours|Scan the QR code/);
  }
  assert.deepEqual(storyDeck([card], "en"), [card]);
  assert.deepEqual(storyDeck([], "en"), []);
});

test("the introduction uses the selected period and sanitized name even without step data", () => {
  const days = [{date:"2024-12-31", steps:0, missingSteps:true, minutes:12}];
  const t = copy("en");
  const long = "李".repeat(19) + "👩🏾‍🚀";
  for (const unit of ["year", "month", "week"] as const) {
    const period = periods(days, unit, "en", t)[0];
    const {cards} = highlights(summarize(days,period)!, period.label, "en", t);
    for (const [input, owner] of [[" Sid ", "Sid's"], ["", "Your"], [" \t\u200b ", "Your"], [long + "extra", `${long}'s`]]) {
      const wrap = personalWrap(cards, input);
      const deck = storyDeck(wrap.cards, "en-US");
      assert.deepEqual(deck.map(c => c.scene.kind), ["title", "time", "summary", "invite"]);
      assert.equal(deck[1], wrap.cover);
      assert.equal(storyLabel(deck[0]), `${owner} Fitness Wrapped for ${period.label}`);
    }
  }
});

test("illustrated title survives PNG overrides and precedes every metric in a 4× recording", async t => {
  const {canvas, text, paths, moves, drawImage} = environment(t, 100);
  const source = highlights(summarize(demoDays())!, "2026", "en", copy("en")).cards;
  const demo = storyDeck(source.map(c => ({...c, demoLabel:"Demo"})), "en");
  const c = storyContext(canvas)!;
  drawStoryFrame(c, demo[0], 0);
  assert.ok(text.includes("Demo") && text.includes("Your"));
  const start = moves.splice(0);
  drawStoryFrame(c, demo[0], .35);
  assert.notDeepEqual(moves, start);
  const deck = storyDeck(personalWrap(source, "Sid").cards, "en");
  assert.equal(storyLabel(deck[0]), "Sid's Fitness Wrapped for 2026");
  const photo = {naturalWidth:800, naturalHeight:600} as HTMLImageElement;
  for (const layout of ["Poster", "Race bib", "Receipt"] as const) {
    paths.length = text.length = 0;
    await renderImage(canvas, deck[0], {layout, tone:palette[4], photo});
    assert.ok(paths.some(d => d.startsWith(logo)));
    assert.deepEqual([...new Set(text)], ["Sid's", "Fitness", "Wrapped", "for 2026"]);
  }
  assert.equal(drawImage.mock.callCount(), 0);
  text.length = 0;
  const progress: number[] = [];
  await saveVideo(deck, new AbortController().signal, p => progress.push(p), 4);
  assert.equal(text[0], "Sid's");
  let index = 0;
  for (const slide of deck.slice(1)) {
    index = text.indexOf(slide.title, index + 1);
    assert.ok(index > 0, slide.scene.kind);
  }
  assert.equal(text.at(-1), "fit-wrapped.netlify.app");
  assert.equal(progress.at(-1), 1);
  assert.deepEqual(progress, [...progress].sort((a, b) => a - b));
});

test("the same sharp invitation QR survives Studio overrides, PNG and the last video frame", async t => {
  const {canvas, text, drawImage, downloads, paths} = environment(t);
  const source = highlights(summarize([{date:"2026-01-01", steps:7}])!, "2026", "en", copy("en")).cards;
  const photo = {naturalWidth:800, naturalHeight:600} as HTMLImageElement;
  const {cards} = personalWrap(source, "Alex", {layout:"Poster", tone:palette[0], photo});
  const deck = storyDeck(cards, "en");
  const invite = deck.at(-1)!;
  const captions = ["Create yours", "with Fit Wrapped", "Scan the QR code", "fit-wrapped.netlify.app"];
  assert.equal(storyLabel(invite), "Create yours with Fit Wrapped. Scan the QR code: fit-wrapped.netlify.app");
  const c = storyContext(canvas)!;
  const fills = t.mock.method(c, "fillRect");
  const modules = () => fills.mock.calls.map(call => call.arguments).filter(([, , w, h]) => w === h);
  drawStoryFrame(c, invite, 0);
  const code = modules();
  const [left, top, size] = code[0];
  assert.ok([left, top, size].every(n => n % 3 === 0));
  const {data} = encode("https://fit-wrapped.netlify.app/", {ecc:"Q", border:0});
  assert.deepEqual(code, data.flatMap((row,y) => row.flatMap((dark,x) =>
    dark ? [[left+x*size, top+y*size, size, size]] : [])));
  for (const layout of ["Poster","Race bib","Receipt"] as const) {
    fills.mock.resetCalls();
    text.length = 0;
    await renderImage(canvas, invite, {layout, tone:palette[4], photo});
    assert.deepEqual(modules(), code);
    assert.deepEqual(text, captions);
  }
  assert.ok(paths.some(d => d.startsWith(logo)));
  assert.equal(drawImage.mock.callCount(), 0);
  await saveImage(invite);
  text.length = 0;
  fills.mock.resetCalls();
  await saveVideo(deck, new AbortController().signal, () => {});
  assert.ok(text.some(s => s.includes("Alex")));
  assert.deepEqual(text.slice(-captions.length), captions);
  assert.deepEqual(modules().slice(-code.length), code);
  assert.deepEqual(downloads, ["fit-wrapped.png", "fit-wrapped.webm"]);
});

for (const input of ["Sid", ""]) {
  test(`Play my wrap paints the animated shoe, not the rings (${input || "unnamed"})`, async t => {
    const { canvas, paths, moves, text, labels } = environment(t);
    const days: Day[] = Array.from({length:83}, (_,i) => ({
      date:iso(Date.UTC(2026,0,1)+i*DAY), steps:i ? 6700 : 10299, meters:i ? 4100 : 5760,
    }));
    // Google Health has optional streams, including days without a step rollup.
    days.push({date:"2026-04-01",steps:0,missingSteps:true,minutes:20,
      workouts:[{date:"2026-04-01",type:"Walking",minutes:20}]});
    const tCopy = {...copy("en"),best:"Peak · day"};
    const period = periods(days,"year","en",tCopy)[0];
    const result = highlights(summarize(days,period)!,period.label,"en",tCopy);
    const { cards, cover } = personalWrap(result.cards,input);
    assert.equal(cover,cards[0]);
    assert.deepEqual(cards.map(c=>c.scene.kind), ["steps","distance","best","month","weekday",
      "streak","workouts","time","style","summary"]);
    canvas.width = 720;
    canvas.height = 1280;
    const c = storyContext(canvas)!;
    const drewShoe = () => paths.splice(0).some(d => d.startsWith(shoe));
    drawStoryFrame(c,cards[0],0);
    assert.ok(drewShoe());
    const entrance = moves.splice(0);
    drawStoryFrame(c,cards[0],0.4);
    assert.ok(drewShoe());
    assert.notDeepEqual(moves.splice(0),entrance);
    for (const caption of ["Fit Wrapped","559,699","6,743","341.96 km"]) {
      assert.ok(text.includes(caption),caption);
    }
    assert.ok(!text.includes("Sid"));
    assert.ok(!text.some(s => s.includes("2026")));
    for (const slide of cards) {
      drawStoryFrame(c,slide,1);
      assert.ok(paths.splice(0).some(d => d.startsWith(logo)),slide.scene.kind);
    }
    assert.ok(labels.some(l => l.value===tCopy.best && l.align==="center" && l.x===540));
    assert.ok(!text.some(s => s.includes(tCopy.sample)));
    await renderImage(canvas,cards[0]);
    assert.ok(drewShoe());
    await saveVideo(cards,new AbortController().signal,()=>{});
    assert.ok(drewShoe());
    await renderImage(canvas,cards[0],{layout:"Poster",tone:palette[0]});
    assert.equal(drewShoe(),false);
    drawStoryFrame(c,card,1);
    assert.deepEqual(paths,[]);
  });
}

test("Best day stands alone and the weekday compares two distinct averages in playback and exports", async t => {
  const {canvas, text} = environment(t);
  const days = Array.from({length:8}, (_,i) => ({
    date:iso(Date.UTC(2026,0,5)+i*DAY), steps:i === 0 ? 13096 : 4000,
  }));
  const {cards} = highlights(summarize(days)!, "2026", "en", copy("en"));
  const best = cards.find(c => c.scene.kind === "best")!;
  const weekday = cards.find(c => c.scene.kind === "weekday")!;
  assert.equal(storyLabel(best), "Best day: January 5, 2026 13,096 Steps");
  assert.equal(storyLabel(weekday), "Most steps on average: Monday 8,548 Steps. Daily average · 2026: 5,137 Steps");
  const check = (kind:string) => {
    const captions = text.splice(0).join(" ");
    if (kind === "best") {
      assert.match(captions, /January 5, 2026/);
      assert.match(captions, /13,096 Steps/);
      assert.doesNotMatch(captions, /Daily average|5,137/);
    } else {
      assert.match(captions, /Most steps on average/i);
      assert.match(captions, /Monday 8,548 Steps/);
      assert.match(captions, /5,137 Steps Daily average · 2026/);
    }
  };
  for (const slide of [best, weekday]) {
    canvas.width = 360;
    canvas.height = 640;
    drawStoryFrame(storyContext(canvas)!, {...slide, demoLabel:"Demo"}, .5);
    check(slide.scene.kind);
    for (const layout of ["Story","Poster","Race bib","Receipt"] as const) {
      const [personal] = personalizeCards([slide],"Alex",{layout,tone:palette[0]});
      await renderImage(canvas, personal);
      check(slide.scene.kind);
      await saveVideo([personal], new AbortController().signal, () => {});
      check(slide.scene.kind);
    }
  }
});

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

test("all formats keep localized scenes, aligned QR modules and full-bleed Studio photos", async t => {
  const { canvas, text, drawImage, setTransform } = environment(t);
  const fills = t.mock.method(canvas.getContext("2d")!, "fillRect");
  const recap = summarize(demoDays())!;
  const photo = { naturalWidth: 1200, naturalHeight: 1800 } as HTMLImageElement;
  for (const ratio of ratios) {
    const { width, height } = frames[ratio];
    const video = videoSize(ratio);
    assert.equal(video.width * video.height, 720 * 1280);
    for (const locale of Object.keys(languages)) {
      const { cards } = highlights(recap, "2026", locale, copy(locale));
      const deck = storyDeck(personalizeCards(cards, "Alex"), locale);
      for (const slide of deck) {
        text.length = 0;
        fills.mock.resetCalls();
        Object.assign(canvas, video);
        drawStoryFrame(storyContext(canvas)!, slide, .5);
        assert.deepEqual(setTransform.mock.calls.at(-1)?.arguments, [2/3, 0, 0, 2/3, 0, 0]);
        if (slide.scene.kind === "title") {
          assert.ok(slide.scene.lines.every(line => text.includes(line)));
        } else {
          assert.ok(text.includes(slide.title));
          assert.ok(text.includes(slide.subtitle) || text.includes(slide.subtitle.toUpperCase()));
          for (const stat of slide.stats) assert.ok(text.includes(stat.value) && text.includes(stat.label));
        }
        if (slide.scene.kind === "invite") {
          const modules = fills.mock.calls.map(call => call.arguments).filter(([, , w, h]) => w === h && w < width);
          assert.ok(modules.length > 300);
          assert.ok(modules.every(([x, y, w]) => [x, y, w].every(n => n % 3 === 0) &&
            x >= 5*w && x <= width-6*w && y >= 5*w && y <= height-6*w));
        }
        const previewText = text.splice(0);
        await renderImage(canvas, slide, undefined, ratio);
        assert.deepEqual([canvas.width, canvas.height], [width, height]);
        assert.deepEqual(text, previewText);
      }
    }
    for (const layout of ["Poster", "Race bib", "Receipt"] as const) {
      await renderImage(canvas, card, { layout, photo, tone: palette[1] }, ratio);
      const [image, x, y, w, h] = drawImage.mock.calls.at(-1)!.arguments;
      assert.equal(image, photo);
      assert.ok(x <= 0 && y <= 0 && x+w >= width && y+h >= height);
      assert.equal(w * photo.naturalHeight, h * photo.naturalWidth);
    }
  }
});

test("a personal wrap uses its applied style in the cover, player, PNG and entire video", async t => {
  const { canvas, text, backgrounds, drawImage, downloads, paths } = environment(t);
  const source = highlights(summarize(demoDays())!, "2026", "en", copy("en")).cards;
  const photo = { naturalWidth: 900, naturalHeight: 1200 } as HTMLImageElement;
  const design = { layout: "Receipt", tone: palette[4], photo } as const;
  const { cover, cards } = personalWrap(source, "Alex", design);
  assert.equal(cover, cards[0]);
  assert.ok(cards.every(slide => slide.design === design));
  assert.ok(source.every(slide => !slide.design));
  canvas.width = 360;
  canvas.height = 640;
  drawStoryFrame(storyContext(canvas)!, cover, 1);
  for (const slide of cards) drawStoryFrame(storyContext(canvas)!, slide, 0.4);
  await saveImage(cards.at(-1)!);
  assert.equal(drawImage.mock.callCount(), cards.length + 2);
  text.length = 0;
  await saveVideo(cards, new AbortController().signal, () => {});
  for (const slide of cards) assert.ok(text.includes(slide.title), slide.scene.kind);
  assert.ok(text.includes("FIT WRAPPED") && text.some(s => s.includes("Alex")));
  assert.ok(drawImage.mock.callCount() >= 2 * cards.length + 2);
  assert.ok(drawImage.mock.calls.every(call => call.arguments[0] === photo));
  assert.equal(backgrounds.length, drawImage.mock.callCount());
  assert.ok(backgrounds.every(color => color === design.tone.color));
  assert.deepEqual(paths, []);
  assert.deepEqual(downloads, ["fit-wrapped.png", "fit-wrapped.webm"]);
});

test("Studio drafts override a single PNG without changing the applied design or original scenes", async t => {
  const { canvas, backgrounds, paths } = environment(t);
  const source = highlights(summarize([{date:"2026-05-01",steps:8000}])!, "2026", "en", copy("en")).cards;
  const applied = {layout:"Race bib", tone:palette[2]} as const;
  const { cover } = personalWrap(source, "", applied);
  await renderImage(canvas, cover, {layout:"Poster", tone:palette[5]});
  assert.deepEqual(backgrounds.splice(0), [palette[5].color]);
  await renderImage(canvas, cover, {layout:"Story", tone:palette[0]});
  assert.ok(paths.splice(0).some(path => path.startsWith(shoe)));
  backgrounds.length = 0;
  await renderImage(canvas, cover);
  assert.deepEqual(backgrounds, [applied.tone.color]);
  assert.equal(cover.design, applied);
  const reset = personalWrap(source, "", undefined);
  assert.equal(reset.cards, source);
  drawStoryFrame(storyContext(canvas)!, reset.cover, 1);
  assert.ok(paths.some(path => path.startsWith(shoe)));
});

test("sparse personal decks use the first recorded metric at cover, player and export sizes", async t => {
  const {canvas, text, paths, setTransform} = environment(t);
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
    const { cards, cover:first } = personalWrap(highlights(summarize([day])!, "2026", "en", labels).cards, "");
    assert.equal(first.scene.kind, kind);
    assert.equal(first.title, value);
    assert.ok(storyLabel(first).startsWith(`2026: ${value} ${first.subtitle}`));
    if (kind !== "steps") assert.deepEqual(cards.map(c => c.scene.kind), [kind, "summary"]);
    text.length = 0;
    paths.length = 0;
    await renderImage(canvas, first);
    assert.ok(paths.some(path => path.startsWith(logo)));
    assert.equal(paths.some(path => path.startsWith(shoe)),kind === "steps");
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

test("the selected speed scales every exported slide and the video progress meter", async t => {
  const { text } = environment(t);
  const signal = new AbortController().signal;
  const cards = [card, { ...card, title: "5 km" }];
  for (const speed of [0.5, 1, 1.3, 2, 3.7, 4]) {
    const progress: number[] = [];
    const start = performance.now();
    await saveVideo(cards, signal, p => progress.push(p), speed);
    // The fake recorder polls every 50 ms; the muxed timeline trims the last tick.
    const duration = 3.7 * cards.length / speed;
    assert.equal(performance.now() - start, Math.ceil(Math.ceil(duration * 30) / 1.5) * 50);
    assert.ok(Math.abs(progress[1] - 1 / (duration * 30)) < 1e-9);
    assert.equal(progress.at(-1), 1);
    assert.ok(text.includes(card.title) && text.includes("5 km"));
    text.length = 0;
  }
  await assert.rejects(saveVideo(cards, signal, () => {}, 0), RangeError);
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

test("fallback joins visible segments across tab switches without adding hidden time", async t => {
  const { files, downloads, stop, text, advance, visibility } = environment(t);
  const progress: number[] = [];
  const cards = [card, { ...card, title: "Final" }];
  let transitions = 0;
  await saveVideo(cards, new AbortController().signal, p => {
    progress.push(p);
    if (transitions < 2 && p > (transitions + 1) / 3) {
      transitions++;
      visibility(true);
      setImmediate(() => {
        advance(60_000);
        visibility(false);
      });
    }
  }, 4);
  assert.deepEqual(progress, [...progress].sort((a,b) => a - b));
  assert.ok(text.indexOf("Final") > text.indexOf(card.title));
  assert.deepEqual(downloads, ["fit-wrapped.webm"]);
  assert.equal(stop.mock.callCount(), 3);
  const input = new Input({ source: new BlobSource(files[0]), formats: [WEBM] });
  const track = (await input.getPrimaryVideoTrack())!;
  const packets = await Array.fromAsync(new EncodedPacketSink(track).packets());
  assert.ok(Math.abs(await input.computeDuration() - 1.85) < 0.002);
  for (let i = 1; i < packets.length; i++) {
    const delta = packets[i].timestamp - packets[i-1].timestamp;
    assert.ok(delta > 0 && delta < 0.05);
  }
  input.dispose();
});

test("the fallback waits if hidden at start, and can be canceled while paused", async t => {
  const { visibility, downloads, stop } = environment(t);
  const controller = new AbortController();
  visibility(true);
  const work = saveVideo([card], controller.signal, p => {
    if (p > 0) {
      visibility(true);
      setImmediate(() => controller.abort());
    }
  });
  await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(stop.mock.callCount(), 0);
  visibility(false);
  await assert.rejects(work, { name: "AbortError" });
  assert.deepEqual(downloads, []);
  assert.equal(stop.mock.callCount(), 1);
});

test("a rapid hide and a suspended animation callback cannot skip the story", async t => {
  const { advance, visibility, stop, text, downloads } = environment(t);
  let dropped = false;
  await saveVideo([card, { ...card, title: "Final" }], new AbortController().signal, p => {
    if (!p) {
      visibility(true);
      setImmediate(() => visibility(false));
    } else if (!dropped && p > .25) {
      dropped = true;
      advance(5000);
    }
  }, 4);
  assert.equal(stop.mock.callCount(), 3);
  assert.ok(text.indexOf("Final") > text.indexOf(card.title));
  assert.deepEqual(downloads, ["fit-wrapped.webm"]);
});

test("a truncated recorder result cannot be downloaded as a complete movie", async t => {
  const { capture, downloads, stop } = environment(t);
  capture.limit = 300;
  await assert.rejects(saveVideo([card], new AbortController().signal, () => {}), /recording failed/);
  assert.deepEqual(downloads, []);
  assert.equal(stop.mock.callCount(), 1);
});

test("unsupported and empty video exports reject with an actionable message", async () => {
  const signal = new AbortController().signal;
  await assert.rejects(saveVideo([], signal, () => {}), /at least one card/);
  await assert.rejects(saveVideo([card], signal, () => {}), /Save an image/);
  await assert.rejects(saveVideo([card], AbortSignal.abort(), () => {}), { name: "AbortError" });
});

test("missing audio encoders never turn a music request into a silent download", async t => {
  const { downloads, files, stop } = environment(t);
  const signal = new AbortController().signal;
  await assert.rejects(saveVideo([card], signal, () => {}, 4, true), /Turn off Music/);
  assert.deepEqual(downloads, []);
  assert.equal(stop.mock.callCount(), 0);
  await saveVideo([card], signal, () => {}, 4, false);
  const input = new Input({ source: new BlobSource(files[0]), formats: [WEBM] });
  assert.equal(await input.getPrimaryAudioTrack(), null);
  input.dispose();
});

test("names stay on the title and Studio bylines, never on illustrated metric cards", async t => {
  const { canvas, text, labels } = environment(t);
  const { cards } = highlights(summarize(demoDays())!, "2026", "en", copy("en"));
  const energy = summarize([{date:"2026-03-01", steps:0, missingSteps:true, kcal:78}])!;
  const name = "Zoë · 李";
  const named = personalizeCards([...cards, highlights(energy, "2026", "en", copy("en")).cards[0]], name);
  const hasName = () => text.splice(0).some(value => value.replaceAll("\u00a0", " ").includes(name));
  for (const card of named) {
    drawStoryFrame(storyContext(canvas)!, card, 0.5);
    assert.equal(hasName(), false, card.scene.kind);
    await renderImage(canvas, card);
    if (card.scene.kind === "best") assert.ok(text.includes(copy("en").best));
    assert.equal(hasName(), false, card.scene.kind);
  }
  await saveVideo(named, new AbortController().signal, () => {});
  assert.ok(!hasName());
  await renderImage(canvas, storyDeck(personalizeCards(cards, name), "en")[0]);
  assert.ok(hasName());
  assert.ok(!labels.some(l => l.value.includes("2026") && l.align === "right"));
  for (const layout of ["Poster", "Race bib", "Receipt"] as const) {
    await renderImage(canvas, { ...named[0], stats: [] }, { layout, tone: palette[0] });
    assert.ok(hasName(), layout);
  }
  await renderImage(canvas, cards[0]);
  assert.ok(!hasName());
  for (const card of cards) {
    await renderImage(canvas, { ...card, demoLabel: "Démo" });
    assert.ok(text.includes("Fit Wrapped") && text.includes("Démo"), card.scene.kind);
    text.length = 0;
  }
});
