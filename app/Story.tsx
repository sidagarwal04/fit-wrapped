"use client";

import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactElement } from "react";
import { ChevronLeft, ChevronRight, Download, Film, Palette, Pause, Play, RotateCcw, Volume2, VolumeX, X } from "lucide-react";
import { drawStoryFrame, saveImage, saveVideo, storyContext, storyLabel, type Design, type StoryCard } from "../lib/artwork";
import { copy } from "../lib/copy";
import { storyDeck } from "../lib/story-invite";
import { createStoryMusic, slideDurationMs } from "../lib/story-music";
import { videoSize, type AspectRatio } from "../lib/story-size";
import RatioPicker from "./RatioPicker";
import Studio from "./Studio";

function Music({ running, enabled, setEnabled }: {
  running: boolean; enabled: boolean; setEnabled: (enabled: boolean) => void;
}) {
  const [audio, setAudio] = useState<ReturnType<typeof createStoryMusic>>();
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => () => audio?.close(), [audio]);
  useEffect(() => {
    if (!audio) return;
    const sync = () => audio.setPlaying(enabled && running && !document.hidden);
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [audio, enabled, running]);
  function toggle() {
    try {
      if (!audio) setAudio(createStoryMusic());
      setEnabled(!enabled);
    } catch {
      setUnavailable(true);
    }
  }
  return <button aria-label="Music" aria-pressed={enabled} disabled={unavailable} onClick={toggle}>
    {enabled ? <Volume2 size={19}/> : <VolumeX size={19}/>}
  </button>;
}

type StoryProps = { cards: StoryCard[]; locale: string; close: () => void } & (
  | { demoActions?: never; applyDesign: (design?: Design) => void }
  | { demoActions: ReactElement; applyDesign?: never }
);

export default function Story({ cards: source, locale, close, demoActions, applyDesign }: StoryProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const meter = useRef<HTMLElement>(null);
  const elapsed = useRef(0);
  const startX = useRef(0);
  const recording = useRef<AbortController | null>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [music, setMusic] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [finished, setFinished] = useState(false);
  const [studio, setStudio] = useState(false);
  const [ratio, setRatio] = useState<AspectRatio>("9:16");
  const sizing = { locale, ratio, onRatioChange: setRatio };
  const [progress, setProgress] = useState<number>();
  const [error, setError] = useState("");
  const t = copy(locale);
  const cards = useMemo(() => storyDeck(source, locale), [source, locale]);
  const card = cards[index];
  const invitation = card.scene.kind === "invite";
  const customizable = !invitation && card.scene.kind !== "title";
  const last = index === cards.length - 1;
  const running = playing && !studio;
  const speedText = `${speed.toLocaleString(locale)}×`;
  // Scale only new time; dragging the slider must not restart the animation loop.
  const advance = useEffectEvent((deltaMs: number) => {
    elapsed.current += deltaMs * speed;
  });
  function move(offset: number) {
    setIndex(i => Math.max(0, Math.min(cards.length - 1, i + offset)));
  }
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    setPlaying(!matchMedia("(prefers-reduced-motion: reduce)").matches);
    return () => { recording.current?.abort(); modal.close(); };
  }, []);
  useEffect(() => {
    elapsed.current = 0;
    setFinished(false);
  }, [card]);
  useEffect(() => {
    const c = storyContext(canvas.current!);
    if (!c) return setError("Canvas is unavailable in this browser.");
    const reduced = card.scene.kind === "invite" || matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0, previous = 0;
    const paint = () => {
      const fraction = Math.min(1, elapsed.current / slideDurationMs);
      // A slide opened while paused should display its complete artwork.
      if (!reduced || !previous) drawStoryFrame(c, card, reduced || (!running && !fraction) ? 1 : fraction);
      if (meter.current) meter.current.style.transform = `scaleX(${fraction})`;
    };
    function tick(now: number) {
      if (!previous || document.hidden) previous = now;
      if (now - previous >= 1000/30) {
        advance(Math.min(now - previous, 100));
        previous = now;
        paint();
        if (elapsed.current >= slideDurationMs) {
          if (last) { setPlaying(false); setFinished(true); }
          else setIndex(index+1);
          return;
        }
      }
      frame = requestAnimationFrame(tick);
    }
    paint();
    if (running) frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [card, index, last, running, ratio]);

  async function record() {
    const controller = new AbortController();
    recording.current = controller;
    setPlaying(false);
    setProgress(0);
    setError("");
    try {
      await saveVideo(cards, controller.signal, p => setProgress(Math.floor(100*p)), speed, music, ratio);
    } catch (error) {
      if (!controller.signal.aborted && error instanceof Error) setError(error.message);
    } finally {
      recording.current = null;
      setProgress(undefined);
    }
  }
  return <>
    <dialog className="fw-player" ref={dialog} aria-label={demoActions ? t.sample : t.stories} onCancel={close}
      onKeyDown={e => {
        if (e.key === "ArrowRight") move(1);
        if (e.key === "ArrowLeft") move(-1);
        if (e.key === "Escape") close();
      }}>
      <div className="fw-preview" data-ratio={ratio} onTouchStart={e => { startX.current = e.touches[0].clientX; }}
        onTouchEnd={e => {
          const diff = e.changedTouches[0].clientX - startX.current;
          if (Math.abs(diff) > 40) move(-Math.sign(diff));
        }}>
        <canvas key={index} ref={canvas} {...videoSize(ratio)} role="img"
          style={invitation ? { animation: "none" } : undefined}
          onContextMenu={demoActions ? e => e.preventDefault() : undefined}
          aria-label={storyLabel(card)} />
        <div className="fw-meter">{cards.map((_,i) =>
          <button key={i} aria-label={`${t.stories} ${i+1}`} aria-current={index === i || undefined}
            onClick={() => setIndex(i)}><i key={index} ref={i === index ? meter : null} className={i <= index ? "done" : ""}/></button>
        )}</div>
      </div>
      <div className="fw-tools">
        <button className="fw-close" aria-label={t.close} onClick={close}><X/></button>
        <span className="kicker">Fit Wrapped · {index+1}/{cards.length}</span>
        <h2>{demoActions ? t.sample : t.stories}</h2>
        <div className="fw-controls">
          <button disabled={!index} aria-label={t.previous} onClick={() => move(-1)}><ChevronLeft/></button>
          {last && finished ? <button aria-label={t.replay} onClick={() => { elapsed.current = 0; setFinished(false); setIndex(0); setPlaying(true); }}><RotateCcw/></button> :
            <button aria-label={playing ? t.pause : t.resume} onClick={() => setPlaying(!playing)}>{playing ? <Pause/> : <Play/>}</button>}
          <button disabled={last} aria-label={t.next} onClick={() => move(1)}><ChevronRight/></button>
          <Music running={running} enabled={music} setEnabled={setMusic}/>
        </div>
        <div className="fw-speed" onKeyDown={e => {
          if (e.key === "ArrowLeft" || e.key === "ArrowRight") e.stopPropagation();
        }}>
          <label>{t.speed}
            <input type="range" min={0.5} max={4} step={0.1} value={speed} aria-valuetext={speedText}
              disabled={progress != null} onChange={e => setSpeed(e.currentTarget.valueAsNumber)}/>
          </label>
          <button aria-label={t.resetSpeed} title={t.resetSpeed} disabled={progress != null} onClick={() => setSpeed(1)}>
            {speedText}<RotateCcw size={14} aria-hidden="true"/>
          </button>
        </div>
        {!demoActions && <RatioPicker {...sizing} disabled={progress != null} />}
        {demoActions ? <div className="fw-demo-actions">{demoActions}</div> : <div className="fw-exports">
          {customizable && <button className="action primary" disabled={progress != null} onClick={() => {setPlaying(false); setStudio(true);}}><Palette/>{t.design}</button>}
          <button className={customizable ? "action" : "action primary"} onClick={() => {setPlaying(false); void saveImage(card, ratio).catch(e => setError(e.message));}}><Download/>{t.image}</button>
          {progress == null ? <button className="action" onClick={record}><Film/>{t.video}</button> :
            <button className="action" onClick={() => recording.current?.abort()}>{t.cancel} {progress}%</button>}
        </div>}
        {error && <p role="alert">{error}</p>}
      </div>
    </dialog>
    {!demoActions && studio && customizable && <Studio {...sizing} card={card} storyLabel={t.stories} applyDesign={applyDesign} close={() => setStudio(false)}/>}
  </>;
}
