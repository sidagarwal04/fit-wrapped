"use client";

import { useEffect, useRef, useState, type ReactElement } from "react";
import { ChevronLeft, ChevronRight, Download, Film, Palette, Pause, Play, RotateCcw, Volume2, VolumeX, X } from "lucide-react";
import { drawStoryFrame, saveImage, saveVideo, type ArtCard } from "../lib/artwork";
import type { Copy } from "../lib/copy";
import Studio from "./Studio";

function Music({ running }: { running:boolean }) {
  const [audio,setAudio] = useState<AudioContext>();
  useEffect(() => () => { void audio?.close(); },[audio]);
  useEffect(() => {
    if (!audio || !running) return;
    const notes = [60,67,72,76,74,67,64,60,57,64,69,72,71,64,60,57,53,60,65,69,72,69,65,60,55,62,67,71,74,71,67,62];
    let i = 0;
    const interval = setInterval(() => {
      if (document.hidden) return;
      const osc = audio.createOscillator(), gain = audio.createGain(), now = audio.currentTime;
      osc.type = "triangle";
      osc.frequency.value = 440 * 2 ** ((notes[i++ % notes.length] - 69) / 12);
      gain.gain.setValueAtTime(.055, now);
      gain.gain.exponentialRampToValueAtTime(.0001, now + .4);
      osc.connect(gain).connect(audio.destination);
      osc.start(); osc.stop(now + .4);
    }, 235);
    return () => clearInterval(interval);
  },[audio,running]);
  return <button aria-label="Music" aria-pressed={!!audio} onClick={() => setAudio(audio ? undefined : new AudioContext())}>
    {audio ? <Volume2 size={19}/> : <VolumeX size={19}/>}
  </button>;
}

export default function Story({ cards, t, close, demoActions }: {
  cards: ArtCard[]; t: Copy; close: () => void; demoActions?: ReactElement;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const meter = useRef<HTMLElement>(null);
  const elapsed = useRef(0);
  const startX = useRef(0);
  const recording = useRef<AbortController | null>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [studio, setStudio] = useState(false);
  const [progress, setProgress] = useState<number>();
  const [error, setError] = useState("");
  const card = cards[index];
  const last = index === cards.length - 1;
  const running = playing && !studio;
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
  }, [card]);
  useEffect(() => {
    const c = canvas.current!.getContext("2d", { alpha: false });
    if (!c) return setError("Canvas is unavailable in this browser.");
    c.setTransform(2/3, 0, 0, 2/3, 0, 0);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const duration = 6000;
    let frame = 0, previous = 0;
    const paint = () => {
      const fraction = Math.min(1, elapsed.current / duration);
      // A slide opened while paused should display its complete artwork.
      if (!reduced || !previous) drawStoryFrame(c, card, reduced || (!running && !fraction) ? 1 : fraction);
      if (meter.current) meter.current.style.transform = `scaleX(${last && !running ? 1 : fraction})`;
    };
    function tick(now: number) {
      if (!previous || document.hidden) previous = now;
      if (now - previous >= 1000/30) {
        elapsed.current += Math.min(now - previous, 100);
        previous = now;
        paint();
        if (elapsed.current >= duration) {
          if (last) setPlaying(false);
          else setIndex(index+1);
          return;
        }
      }
      frame = requestAnimationFrame(tick);
    }
    paint();
    if (running) frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [card, index, last, running]);

  async function record() {
    const controller = new AbortController();
    recording.current = controller;
    setPlaying(false);
    setProgress(0);
    setError("");
    try {
      await saveVideo(cards,controller.signal, p => setProgress(Math.floor(100*p)));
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
      <div className="fw-preview" onTouchStart={e => { startX.current = e.touches[0].clientX; }}
        onTouchEnd={e => {
          const diff = e.changedTouches[0].clientX - startX.current;
          if (Math.abs(diff) > 40) move(-Math.sign(diff));
        }}>
        <canvas key={index} ref={canvas} width={720} height={1280} role="img"
          onContextMenu={demoActions ? e => e.preventDefault() : undefined}
          aria-label={`${card.eyebrow}: ${card.title} ${card.subtitle}. ${card.stats.map(s=>`${s.label}: ${s.value}`).join(". ")}`} />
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
          {last && !playing ? <button aria-label={t.replay} onClick={() => { elapsed.current = 0; setIndex(0); setPlaying(true); }}><RotateCcw/></button> :
            <button aria-label={playing ? t.pause : t.resume} onClick={() => setPlaying(!playing)}>{playing ? <Pause/> : <Play/>}</button>}
          <button disabled={last} aria-label={t.next} onClick={() => move(1)}><ChevronRight/></button>
          <Music running={running}/>
        </div>
        {demoActions ? <div className="fw-demo-actions">{demoActions}</div> : <div className="fw-exports">
          <button className="action primary" disabled={progress != null} onClick={() => {setPlaying(false); setStudio(true);}}><Palette/>{t.design}</button>
          <button className="action" onClick={() => {setPlaying(false); void saveImage(card).catch(e => setError(e.message));}}><Download/>{t.image}</button>
          {progress == null ? <button className="action" onClick={record}><Film/>{t.video}</button> :
            <button className="action" onClick={() => recording.current?.abort()}>{t.cancel} {progress}%</button>}
        </div>}
        {error && <p role="alert">{error}</p>}
      </div>
    </dialog>
    {!demoActions && studio && <Studio card={card} storyLabel={t.stories} close={() => setStudio(false)}/>}
  </>;
}
