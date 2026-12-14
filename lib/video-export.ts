import {
  BlobSource, BufferTarget, CanvasSource, EncodedAudioPacketSource, EncodedPacketSink, EncodedVideoPacketSource,
  getFirstEncodableVideoCodec, Input, MP4, Mp4OutputFormat, Output, Quality, WEBM, WebMOutputFormat,
  type EncodedPacket, type VideoCodec, type VideoSource,
} from "mediabunny";
import { musicFormats, musicUnavailable, writeMusic } from "./video-music";

const fps = 30;
const secondsPerCard = 3.7;
const bitrate = 4_000_000;
const captureWindow = 6; // 200 ms: recorder startup allowance and maximum presentation gap.
export const unsupported = "This browser can’t record a story video. Save an image or try a newer browser.";
const failed = "Video recording failed. Close other apps and try again, or save a PNG.";

type Render = (frame: number) => void;
type MusicFormats = Awaited<ReturnType<typeof musicFormats>> | undefined;

async function mux(source: VideoSource, mp4: boolean, signal: AbortSignal, musicDuration: number | undefined,
  write: () => Promise<void>) {
  const target = new BufferTarget();
  const output = new Output({ target, format: mp4 ? new Mp4OutputFormat() : new WebMOutputFormat() });
  output.addVideoTrack(source);
  const codec = mp4 ? "aac" : "opus";
  const audio = musicDuration ? new EncodedAudioPacketSource(codec) : undefined;
  if (audio) output.addAudioTrack(audio);
  const cancel = () => { void output.cancel(); };
  signal.throwIfAborted();
  signal.addEventListener("abort", cancel);
  try {
    await output.start();
    if (audio && musicDuration) await writeMusic(audio, codec, musicDuration, signal);
    await write();
    signal.throwIfAborted();
    await output.finalize();
    if (!target.buffer?.byteLength) throw new Error(failed);
    const extension = mp4 ? "mp4" : "webm";
    return new File([target.buffer], `fit-wrapped.${extension}`, { type: `video/${extension}` });
  } finally {
    signal.removeEventListener("abort", cancel);
    if (output.state !== "finalized") await output.cancel();
    signal.throwIfAborted();
  }
}

export async function exportVideo(canvas: HTMLCanvasElement, cards: number, speed: number, music: boolean, signal: AbortSignal,
  onProgress: (fraction: number) => void, draw: (index: number, progress: number) => void) {
  // Round once for the whole movie, not per card (at 4× a card spans 27.75 frames).
  const frameCount = secondsPerCard * fps * cards / speed;
  const duration = frameCount / fps;
  const frames = Math.ceil(frameCount);
  let reported = -1;
  const render: Render = frame => {
    signal.throwIfAborted();
    const position = frame * speed / (secondsPerCard * fps);
    const index = Math.floor(position);
    draw(index, position - index);
    if (frame > reported) {
      reported = frame;
      onProgress(frame / frameCount);
    }
    signal.throwIfAborted();
  };

  const quality = new Quality({ bitrate });
  // Pick a playable pair, e.g. prefer WebM/Opus to silent MP4 when AAC is missing.
  const formats = music ? await musicFormats() : undefined;
  const candidates: VideoCodec[] = [];
  if (!formats || formats.mp4) candidates.push("avc");
  if (!formats || formats.webm) candidates.push("vp9", "vp8");
  const codec = typeof VideoFrame !== "undefined" && typeof VideoEncoder !== "undefined"
    ? await getFirstEncodableVideoCodec(candidates, {
      width: canvas.width, height: canvas.height, quality,
    }) : null;
  if (!codec) return recordVisible(canvas, frames, duration, render, signal, formats);

  // CanvasSource snapshots each drawing and applies encoder backpressure. A suspended
  // tab just stops submitting frames; the next timestamp never depends on wall time.
  const encoded = new Set<number>();
  const source = new CanvasSource(canvas, {
    codec, quality, latencyMode: "quality",
    onEncodedPacket(packet) {
      const index = Math.round(packet.timestamp * fps);
      if (!packet.byteLength || encoded.has(index) || Math.abs(packet.timestamp - index / fps) > .001) {
        throw new Error(failed);
      }
      encoded.add(index);
    },
  });
  const file = await mux(source, codec === "avc", signal, music ? duration : undefined, async () => {
    for (let i = 0; i < frames; i++) {
      render(i);
      const start = i / fps;
      await source.add(start, Math.min((i + 1) / fps, duration) - start);
    }
  });
  // A successful flush alone does not prove the encoder emitted every frame.
  for (let i = 0; i < frames; i++) if (!encoded.has(i)) throw new Error(failed);
  return file;
}

function recorderFor(stream: MediaStream, music: MusicFormats) {
  const formats = ["video/mp4;codecs=avc1.42E01F", "video/mp4", "video/webm;codecs=vp9",
    "video/webm;codecs=vp8", "video/webm"];
  for (const mimeType of formats) {
    if (music && !(mimeType.startsWith("video/mp4") ? music.mp4 : music.webm)) continue;
    if (!MediaRecorder.isTypeSupported(mimeType)) continue;
    try {
      return new MediaRecorder(stream, { mimeType, videoBitsPerSecond: bitrate });
    } catch {
      // Some browsers advertise the container without a usable encoder.
    }
  }
  throw new Error(music ? musicUnavailable : unsupported);
}

function waitForVisible(signal: AbortSignal) {
  signal.throwIfAborted();
  if (!document.hidden) return;
  return new Promise<void>((resolve, reject) => {
    function check() {
      if (document.hidden && !signal.aborted) return;
      document.removeEventListener("visibilitychange", check);
      signal.removeEventListener("abort", check);
      if (signal.aborted) reject(signal.reason);
      else resolve();
    }
    document.addEventListener("visibilitychange", check);
    signal.addEventListener("abort", check);
  });
}

// MediaRecorder.pause() can leave gaps in presentation timestamps. End the
// segment instead, then join only the visible portions without re-encoding.
async function capture(canvas: HTMLCanvasElement, start: number, frames: number, render: Render, signal: AbortSignal,
  music: MusicFormats) {
  render(start);
  const stream = canvas.captureStream(fps);
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  let recorder: MediaRecorder | undefined;
  let animation = 0;
  let end = start;
  const chunks: Blob[] = [];
  try {
    const active = recorderFor(stream, music);
    recorder = active;
    await new Promise<void>((resolve, reject) => {
      let stopping = false;
      function stop() {
        if (stopping) return;
        stopping = true;
        cancelAnimationFrame(animation);
        try { active.stop(); } catch { reject(new Error(failed)); }
      }
      signal.addEventListener("abort", () => reject(signal.reason), options);
      document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); }, options);
      for (const track of stream.getTracks()) {
        track.addEventListener("mute", stop, options);
        track.addEventListener("ended", () => { if (!stopping) reject(new Error(failed)); }, options);
      }
      active.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
      active.onerror = () => reject(new Error(failed));
      active.onstop = () => stopping ? resolve() : reject(new Error(failed));
      try { active.start(); } catch { return reject(new Error(failed)); }
      const began = performance.now();
      function tick(now: number) {
        if (stopping) return;
        const next = start + Math.floor((now - began) * fps / 1000);
        // Some platforms suspend animation callbacks before visibilitychange.
        if (document.hidden || next - end > captureWindow) return stop();
        if (next >= frames) {
          end = frames;
          return stop();
        }
        if (next > end) {
          end = next;
          try { render(end); } catch (error) { return reject(error); }
        }
        if (!stopping) animation = requestAnimationFrame(tick);
      }
      if (document.hidden) stop();
      else animation = requestAnimationFrame(tick);
    });
    return { end, blob: new Blob(chunks, { type: recorder.mimeType }) };
  } finally {
    cancelAnimationFrame(animation);
    listeners.abort();
    try {
      if (recorder && recorder.state !== "inactive") recorder.stop();
    } finally {
      stream.getTracks().forEach(track => track.stop());
    }
  }
}

function sameConfig(a: VideoDecoderConfig, b: VideoDecoderConfig) {
  if (a.codec !== b.codec) return false;
  // MP4 stores decoder setup (including H.264 parameter sets) once per track.
  const bytes = (data: AllowSharedBufferSource) => ArrayBuffer.isView(data)
    ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(data);
  if (!a.description || !b.description) return a.description === b.description;
  const left = bytes(a.description), right = bytes(b.description);
  return left.length === right.length && left.every((v, i) => v === right[i]);
}

async function recordVisible(canvas: HTMLCanvasElement, frames: number, duration: number, render: Render, signal: AbortSignal,
  music: MusicFormats) {
  if (!canvas.captureStream || typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported) {
    throw new Error(music ? musicUnavailable : unsupported);
  }
  const packets: EncodedPacket[] = [];
  let source: EncodedVideoPacketSource | undefined;
  let config: VideoDecoderConfig | undefined;
  let mp4 = false;
  let start = 0;
  let stalls = 0;
  while (start < frames) {
    await waitForVisible(signal);
    signal.throwIfAborted();
    if (document.hidden) continue;
    const { end, blob } = await capture(canvas, start, frames, render, signal, music);
    // A quick tab switch can stop capture before the first keyframe. Replay
    // just that sliver and leave enough frames for the final segment to start.
    const until = end === frames ? frames : Math.min(end, frames - captureWindow);
    if (until - start < captureWindow && end !== frames) {
      if (!document.hidden && ++stalls > 2) throw new Error(failed);
      continue;
    }
    stalls = 0;
    if (!blob.size) throw new Error(failed);
    const input = new Input({ source: new BlobSource(blob), formats: [MP4, WEBM] });
    try {
      const track = await input.getPrimaryVideoTrack();
      const codec = await track?.getCodec();
      const decoder = await track?.getDecoderConfig();
      if (!track || !codec || !decoder || (config && !sameConfig(config, decoder)) ||
          await track.getCodedWidth() !== canvas.width || await track.getCodedHeight() !== canvas.height) {
        throw new Error(failed);
      }
      source ??= new EncodedVideoPacketSource(codec);
      config ??= decoder;
      mp4 = (await input.getFormat()) === MP4;
      const segment: EncodedPacket[] = [];
      for await (const packet of new EncodedPacketSink(track).packets()) {
        signal.throwIfAborted();
        segment.push(packet);
      }
      const first = segment[0];
      if (first?.type !== "key" || segment.length < 2) throw new Error(failed);
      const length = Math.min(until / fps, duration) - start / fps;
      // WebM timestamps are rounded to milliseconds. Drop a sample that
      // rounds onto the next segment's first timestamp.
      const times = segment.map(p => p.timestamp - first.timestamp).filter(t => t < length - .001).sort((a, b) => a - b);
      const durations = new Map<number, number>();
      for (let i = 0; i < times.length; i++) {
        const span = (times[i + 1] ?? length) - times[i];
        // Never stretch a truncated or stalled recording over missing slides.
        if (span <= 0 || span > captureWindow / fps) throw new Error(failed);
        durations.set(times[i], span);
      }
      let trimmed = false;
      for (const packet of segment) {
        const offset = packet.timestamp - first.timestamp;
        const span = durations.get(offset);
        if (!span) { trimmed = true; continue; }
        // Never include a B-frame after discarding its reference frame.
        if (trimmed || !packet.byteLength) throw new Error(failed);
        packets.push(packet.clone({ timestamp: start / fps + offset, duration: span }));
      }
      start = until;
    } finally {
      input.dispose();
    }
  }
  if (!source || !packets.length) throw new Error(failed);
  const video = source;
  return mux(video, mp4, signal, music ? duration : undefined, async () => {
    for (const packet of packets) {
      signal.throwIfAborted();
      await video.add(packet, packet === packets[0] ? { decoderConfig: config } : undefined);
    }
  });
}
