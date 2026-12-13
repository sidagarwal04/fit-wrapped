"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Film, Palette, Pause, Play, RotateCcw, Volume2, VolumeX, X } from "lucide-react";
import { downloadFile, palette, renderImage, saveVideo, type ArtCard } from "../lib/artwork";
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

export default function Story({ cards, t, close }: {cards: ArtCard[]; t: Copy; close: () => void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const startX = useRef(0);
  const recording = useRef<AbortController | null>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [studio, setStudio] = useState(false);
  const [image, setImage] = useState<File>();
  const [progress, setProgress] = useState<number>();
  const [error, setError] = useState("");
  const card = cards[index];
  const last = index === cards.length - 1;
  const running = playing && !last && !studio && !!image;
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
    let active = true;
    setImage(undefined);
    const tone = palette[[0,1,3,4,2,5,7][index % 7]];
    renderImage(canvas.current!, card, {layout:"Poster", tone})
      .then(file => { if (active) setImage(file); })
      .catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [card,index]);
  useEffect(() => {
    if (!running) return;
    const timer = setTimeout(() => setIndex(index+1), 6000);
    return () => clearTimeout(timer);
  }, [running,index]);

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
    <dialog className="fw-player" ref={dialog} aria-label={t.stories} onCancel={close}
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
        <canvas key={index} ref={canvas} role="img" aria-label={`${card.eyebrow}: ${card.title} ${card.subtitle}`} />
        <div className="fw-meter">{cards.map((_,i) =>
          <button key={i} aria-label={`${t.stories} ${i+1}`} aria-current={index === i || undefined}
            onClick={() => setIndex(i)}><i className={i === index && running ? "playing" : i <= index ? "done" : ""}/></button>
        )}</div>
      </div>
      <div className="fw-tools">
        <button className="fw-close" aria-label={t.close} onClick={close}><X/></button>
        <span className="kicker">Fit Wrapped · {index+1}/{cards.length}</span>
        <h2>{t.stories}</h2>
        <div className="fw-controls">
          <button disabled={!index} aria-label={t.previous} onClick={() => move(-1)}><ChevronLeft/></button>
          {last ? <button aria-label={t.replay} onClick={() => { setIndex(0); setPlaying(true); }}><RotateCcw/></button> :
            <button aria-label={playing ? t.pause : t.resume} onClick={() => setPlaying(!playing)}>{playing ? <Pause/> : <Play/>}</button>}
          <button disabled={last} aria-label={t.next} onClick={() => move(1)}><ChevronRight/></button>
          <Music running={running}/>
        </div>
        <div className="fw-exports">
          <button className="action primary" disabled={progress != null} onClick={() => {setPlaying(false); setStudio(true);}}><Palette/>{t.design}</button>
          <button className="action" disabled={!image} onClick={() => {setPlaying(false); if (image) downloadFile(image);}}><Download/>{t.image}</button>
          {progress == null ? <button className="action" onClick={record}><Film/>{t.video}</button> :
            <button className="action" onClick={() => recording.current?.abort()}>{t.cancel} {progress}%</button>}
        </div>
        {error && <p role="alert">{error}</p>}
      </div>
    </dialog>
    {studio && <Studio card={card} close={() => setStudio(false)}/>}
  </>;
}
