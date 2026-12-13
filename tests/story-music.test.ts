import assert from "node:assert/strict";
import test from "node:test";
import { createStoryMusic, slideDurationMs } from "../lib/story-music";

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
