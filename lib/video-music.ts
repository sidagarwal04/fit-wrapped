import {
  AudioSample, AudioSampleSource, canEncodeAudio, Mp4OutputFormat, NullTarget, Output, Quality, WebMOutputFormat,
  type EncodedAudioPacketSource, type EncodedPacket,
} from "mediabunny";
import { storySoundtrack } from "./story-music";

export const musicUnavailable = "This browser couldn’t export the music. Turn off Music to save a silent video, or try another browser.";
const sampleRate = 48000;
const quality = new Quality({ bitrate: 96_000 });

export async function musicFormats() {
  const options = { sampleRate, numberOfChannels: 1, quality };
  const [mp4, webm] = await Promise.all([canEncodeAudio("aac", options), canEncodeAudio("opus", options)]);
  if ((!mp4 && !webm) || typeof AudioData === "undefined") throw new Error(musicUnavailable);
  return { mp4, webm };
}

// Let Mediabunny compensate for the platform's encoder delay. Capture the
// compressed packets once, so we can remove trailing AAC/Opus block padding
// before muxing. The scratch output never stores a second file.
export async function writeMusic(track: EncodedAudioPacketSource, codec: "aac" | "opus",
  duration: number, signal: AbortSignal) {
  const output = new Output({
    target: new NullTarget(), format: codec === "aac" ? new Mp4OutputFormat() : new WebMOutputFormat(),
  });
  const packets: EncodedPacket[] = [];
  let decoderConfig: AudioDecoderConfig | undefined;
  const source = new AudioSampleSource({
    codec, quality, transform: { sampleRate },
    onEncodedPacket(packet, meta) {
      decoderConfig ??= meta?.decoderConfig;
      packets.push(packet);
    },
  });
  output.addAudioTrack(source);
  const cancel = () => { void output.cancel(); };
  signal.throwIfAborted();
  signal.addEventListener("abort", cancel);
  try {
    await output.start();
    for (const block of storySoundtrack(duration)) {
      signal.throwIfAborted();
      const sample = new AudioSample({ ...block, numberOfChannels: 1, format: "f32-planar" });
      try { await source.add(sample); } finally { sample.close(); }
    }
    await output.finalize();
    if (!decoderConfig || !packets.length) throw new Error(musicUnavailable);

    // WebM expresses priming as CodecDelay and shifts block times forward.
    // MP4 uses an edit list, so its timeline already starts at zero.
    const first = packets[0].timestamp;
    const end = duration + (codec === "opus" ? Math.min(0, first) : 0);
    let cursor = first;
    for (const packet of packets) {
      signal.throwIfAborted();
      if (packet.timestamp >= end) break;
      if (!packet.byteLength || Math.abs(packet.timestamp - cursor) > .001) throw new Error(musicUnavailable);
      cursor = Math.min(end, packet.timestamp + packet.duration);
      await track.add(packet.clone({ duration: cursor - packet.timestamp }), packet === packets[0] ? { decoderConfig } : undefined);
    }
    if (first > .001 || cursor < end - .001) throw new Error(musicUnavailable);
    track.close();
  } catch (cause) {
    signal.throwIfAborted();
    throw new Error(musicUnavailable, { cause });
  } finally {
    signal.removeEventListener("abort", cancel);
    if (output.state !== "finalized") await output.cancel();
  }
}
