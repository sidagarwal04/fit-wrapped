// Eight bars at two bars per slide. Render one seamless buffer on the first
// music tap, so the canvas workload never affects the rhythm.
export const slideDurationMs = 5500;
const beat = slideDurationMs / 8000;
const rate = 24000;
const level = .6;
const tau = 2 * Math.PI;

// Bass root, close-voiced keys and a sparse, answering melody (beat, MIDI note).
const bars: [number, number[], [number, number][]][] = [
  [41, [57, 60, 64, 67], [[.5, 72], [1.5, 76], [2, 74], [3, 72]]],
  [40, [55, 59, 62, 67], [[.5, 71], [2, 67]]],
  [33, [55, 59, 60, 64], [[0, 69], [1.5, 72], [2, 76], [3.5, 79]]],
  [36, [55, 57, 62, 64], [[.5, 76], [1, 74], [2.5, 72]]],
  [41, [57, 60, 64, 67], [[.5, 72], [1.5, 76], [2, 79], [3, 81]]],
  [40, [55, 59, 62, 67], [[0, 79], [1.5, 76], [2.5, 71]]],
  [38, [53, 57, 60, 64], [[.5, 69], [1, 72], [2.5, 76], [3, 74]]],
  [43, [53, 57, 59, 64], [[.5, 71], [1.5, 69], [2, 67], [3.5, 69]]],
];

function renderLoop() {
  const mix = new Float32Array(rate * beat * 4 * bars.length);
  function sample(seconds: number, wave: (t: number) => number) {
    const sound = new Float32Array(rate * seconds);
    for (let i = 0; i < sound.length; i++) sound[i] = wave(i / rate);
    return sound;
  }
  function play(sound: Float32Array, at: number, level: number) {
    // Let the last notes and their echoes ring into the next downbeat.
    const start = Math.round(at * beat * rate);
    for (let i = 0; i < sound.length; i++) mix[(start + i) % mix.length] += level * sound[i];
  }

  // Soft electric keys: bright attack settling into a rounded fundamental.
  const notes = new Map<number, Float32Array>();
  function key(midi: number) {
    const cached = notes.get(midi);
    if (cached) return cached;
    const frequency = 440 * 2 ** ((midi - 69) / 12);
    const bass = midi < 53;
    const duration = bass ? 1.1 : 2;
    const note = sample(duration, t => {
      const phase = tau * frequency * t;
      const attack = Math.min(1, t / (bass ? .016 : .009));
      const body = Math.sin(phase) + .3 * Math.sin(2.002 * phase);
      const tine = .19 * Math.sin(3.007 * phase) * Math.exp(-8 * t);
      const release = Math.min(1, (duration - t) * 20);
      return attack * (body + tine) * Math.exp((bass ? -5 : -2.7) * t) * release;
    });
    notes.set(midi, note);
    return note;
  }

  const kick = sample(.38, t => Math.sin(tau * (51 * t + 2.2 * (1 - Math.exp(-42 * t)))) *
    Math.min(1, t * 300) * Math.exp(-19 * t));
  // The preview and the offline export must reproduce the same percussion.
  let seed = 42;
  function noiseSample() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2 ** 32 - .5;
  }
  let previous = 0;
  const shaker = sample(.11, t => {
    const noise = noiseSample();
    const high = noise - previous;
    previous = noise;
    return high * Math.min(1, t * 200) * Math.exp(-54 * t);
  });
  const snare = sample(.22, t => {
    previous += .5 * (noiseSample() - previous);
    return (previous + .18 * Math.sin(tau * 185 * t)) * Math.min(1, t * 400) * Math.exp(-30 * t);
  });

  bars.forEach(([root, chord, melody], bar) => {
    const start = bar * 4;
    play(kick, start, .32);
    play(kick, start + (bar % 2 ? 2.54 : 2), .25);
    for (const backbeat of [1, 3]) play(snare, start + backbeat + .018, .24);
    for (let i = 0; i < 4; i++) play(shaker, start + i + .54, i % 2 ? .056 : .08);
    play(key(root), start + .02, .22);
    play(key(root + 7), start + 1.54, .1);
    play(key(root), start + 2.54, .16);
    chord.forEach((note, i) => {
      play(key(note), start + .04 + i * .013, .064);
      play(key(note), start + 2.54 + i * .013, .036);
    });
    for (const [at, note] of melody) {
      const when = start + at + (at % 1 ? .04 : 0);
      play(key(note), when, .094);
      play(key(note), when + .75, .021);
    }
  });
  return mix;
}

// Only the number of samples depends on the export speed. Use the original
// sample clock and fade the two outer edges, never the internal loop points.
export function* storySoundtrack(seconds: number) {
  const loop = renderLoop();
  const count = Math.round(seconds * rate);
  const block = rate / 4;
  for (let start = 0; start < count; start += block) {
    const data = new Float32Array(Math.min(block, count - start));
    for (let i = 0; i < data.length; i++) {
      const n = start + i;
      const fade = Math.min(1, n / (.025 * rate), (count - 1 - n) / (.1 * rate));
      data[i] = loop[n % loop.length] * level * fade;
    }
    yield { data, sampleRate: rate, timestamp: start / rate };
  }
}

export function createStoryMusic() {
  const audio = new AudioContext();
  const source = audio.createBufferSource();
  const volume = audio.createGain();
  try {
    const samples = renderLoop();
    source.buffer = audio.createBuffer(1, samples.length, rate);
    source.buffer.copyToChannel(samples, 0);
    source.loop = true;
    volume.gain.value = 0;
    source.connect(volume).connect(audio.destination);
    source.start();
  } catch (error) {
    void audio.close();
    throw error;
  }

  // Reuse one source, including across rapid toggles. Suspending its clock
  // preserves the exact beat through a pause or a trip to another tab.
  let suspend: ReturnType<typeof setTimeout> | undefined;
  return {
    setPlaying(playing: boolean) {
      clearTimeout(suspend);
      volume.gain.setTargetAtTime(playing ? level : 0, audio.currentTime, playing ? .12 : .012);
      if (playing) void audio.resume();
      else suspend = setTimeout(() => void audio.suspend(), 90);
    },
    close() {
      clearTimeout(suspend);
      source.stop();
      void audio.close();
    },
  };
}
