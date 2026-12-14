import assert from "node:assert/strict";
import test from "node:test";
import { createStoryMusic, slideDurationMs, storySoundtrack } from "../lib/story-music";

test("story music loops cleanly and reuses one source across pauses and rapid toggles", t => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const start = t.mock.fn(), stop = t.mock.fn(), suspend = t.mock.fn(), close = t.mock.fn();
  const targets: number[] = [];
  const volume = {
    gain: { value: 1, setTargetAtTime(value: number) { targets.push(value); } },
    connect() {},
  };
  const source = { start, stop, loop: false, connect: () => volume };
  let samples: Float32Array = new Float32Array(), rate = 0;
  class Audio {
    currentTime = 0;
    createBufferSource = () => source;
    createGain = () => volume;
    createBuffer(_: number, length: number, sampleRate: number) {
      rate = sampleRate;
      samples = new Float32Array(length);
      return { copyToChannel: (data: Float32Array) => samples.set(data) };
    }
    resume() {}
    suspend = suspend;
    close = close;
  }
  const original = Object.getOwnPropertyDescriptor(globalThis, "AudioContext");
  Object.defineProperty(globalThis, "AudioContext", { configurable: true, value: Audio });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "AudioContext", original);
    else Reflect.deleteProperty(globalThis, "AudioContext");
  });

  const music = createStoryMusic();
  assert.equal(source.loop, true);
  assert.equal(volume.gain.value, 0);
  assert.equal(samples.length / rate, 4 * slideDurationMs / 1000);
  const peak = samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
  assert.ok(peak > .1 && peak < 1);
  assert.ok(Math.abs(samples[0] - samples.at(-1)!) < .01);

  // The offline mix must share the player's instrument samples and gain,
  // including the percussion, on both sides of its 22-second loop point.
  let offset = 0;
  for (const block of storySoundtrack(29.6)) {
    assert.equal(block.sampleRate, rate);
    assert.equal(block.timestamp, offset / rate);
    for (let i = 0; i < block.data.length; i += 13) {
      const n = offset + i;
      if (n >= .025 * rate && n < 29.5 * rate) {
        assert.equal(block.data[i], Math.fround(samples[n % samples.length] * .6));
      }
    }
    offset += block.data.length;
  }
  assert.equal(offset, 29.6 * rate);

  music.setPlaying(true);
  assert.ok(targets.at(-1)! > 0);
  music.setPlaying(false);
  assert.equal(targets.at(-1), 0);
  music.setPlaying(true);
  t.mock.timers.tick(200);
  assert.equal(suspend.mock.callCount(), 0);
  music.setPlaying(false);
  t.mock.timers.tick(200);
  assert.equal(suspend.mock.callCount(), 1);
  music.setPlaying(true);
  music.setPlaying(false);
  music.close();
  t.mock.timers.tick(200);
  assert.equal(suspend.mock.callCount(), 1);
  assert.equal(start.mock.callCount(), 1);
  assert.equal(stop.mock.callCount(), 1);
  assert.equal(close.mock.callCount(), 1);
});

test("music starts at zero, stays at the original tempo and fades at the actual cutoff", () => {
  const mix = (speed: number) => {
    const duration = 3.7 * 4 / speed;
    const blocks = [...storySoundtrack(duration)];
    const length = blocks.reduce((n, b) => n + b.data.length, 0);
    assert.equal(length, Math.round(duration * blocks[0].sampleRate));
    assert.equal(Math.abs(blocks[0].data[0]), 0);
    assert.equal(Math.abs(blocks.at(-1)!.data.at(-1)!), 0);
    return blocks;
  };
  const normal = mix(1);
  for (const speed of [.5, 1.3, 4]) {
    assert.deepEqual(mix(speed).slice(0, 12), normal.slice(0, 12));
  }
});
