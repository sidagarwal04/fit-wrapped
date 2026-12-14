"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Check, CircleGauge, Download, ImagePlus, Layers, ReceiptText, RotateCcw, Share2, Sparkles, Ticket, X } from "lucide-react";
import { downloadFile, palette, renderImage, storyLabel as describeCard, type StoryCard, type Design } from "../lib/artwork";
import { frames, type AspectRatio } from "../lib/story-size";
import RatioPicker, { type RatioProps } from "./RatioPicker";
import { studioLabels } from "./studioLabels";
import styles from "./studio.module.css";

const layouts = [
  { name: "Poster", Icon: CircleGauge },
  { name: "Race bib", Icon: Ticket },
  { name: "Receipt", Icon: ReceiptText },
] as const;

type Preview = { card: StoryCard; design: Design; ratio: AspectRatio; file: File; shareable: boolean };

export default function Studio({ card, storyLabel, applyDesign, close, locale, ratio, onRatioChange }: RatioProps & {
  card: StoryCard; storyLabel: string; applyDesign: (design?: Design) => void; close: () => void;
}) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const labels = studioLabels(locale);
  const [design, setDesign] = useState<Design>(card.design ?? { layout: "Story", tone: palette[0] });
  const [preview, setPreview] = useState<Preview>();
  const [message, setMessage] = useState("");
  const [loadingPhoto, setLoadingPhoto] = useState(false);
  const [sharing, setSharing] = useState(false);
  const ready = preview?.card === card && preview.design === design && preview.ratio === ratio && !loadingPhoto && !sharing;
  const original = design.layout === "Story";
  const restore = card.design && (original || (design.layout === card.design.layout &&
    design.tone === card.design.tone && design.photo === card.design.photo));

  useLayoutEffect(() => {
    const modal = dialog.current!;
    const overflow = document.body.style.overflow;
    modal.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      modal.close();
      document.body.style.overflow = overflow;
    };
  }, []);

  // Prepare the exact preview file in advance so sharing keeps the user's tap activation.
  useEffect(() => {
    let current = true;
    const output = document.createElement("canvas");
    setMessage("");
    renderImage(output, card, design, ratio).then(file => {
      if (!current) return;
      const c = canvas.current?.getContext("2d");
      if (!c) throw new Error("Can’t display the preview in this browser.");
      c.drawImage(output, 0, 0);
      const shareable = typeof navigator.share === "function" && !!navigator.canShare?.({ files: [file] });
      setPreview({ card, design, ratio, file, shareable });
    }).catch(() => {
      if (current) setMessage("Couldn’t make the image. Try another photo or layout.");
    });
    return () => { current = false; };
  }, [card, design, ratio]);

  async function addPhoto(file: File) {
    if (!/^image\/(png|jpeg|webp|avif|heic|heif)$/i.test(file.type)) {
      setMessage("Choose a photo in JPG, PNG, WebP, AVIF or HEIC format.");
      return;
    }
    setLoadingPhoto(true);
    setMessage("");
    const url = URL.createObjectURL(file);
    try {
      const photo = new Image();
      photo.src = url;
      await photo.decode();
      setDesign(previous => ({ ...previous, photo }));
    } catch {
      setMessage("This photo couldn’t be opened. Try a JPG or PNG instead.");
    } finally {
      URL.revokeObjectURL(url);
      setLoadingPhoto(false);
    }
  }

  async function share() {
    if (!ready || !preview) return;
    setSharing(true);
    setMessage("");
    try {
      await navigator.share({ files: [preview.file], title: "Fit Wrapped" });
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) {
        setMessage("Sharing is unavailable. Download the PNG and share it from your device.");
      }
    } finally {
      setSharing(false);
    }
  }

  function download() {
    if (!ready || !preview) return;
    try {
      downloadFile(preview.file);
      setMessage(labels.started);
    } catch {
      setMessage("Couldn’t start the download. Check your browser’s download settings.");
    }
  }

  return (
    <dialog ref={dialog} className={styles.modal} aria-labelledby={id}
      onCancel={event => { event.preventDefault(); close(); }}
      onClick={event => { event.stopPropagation(); if (event.target === event.currentTarget) close(); }}
      onKeyDown={event => event.stopPropagation()}
      onTouchStart={event => event.stopPropagation()} onTouchEnd={event => event.stopPropagation()}>
      <div className={styles.shell}>
        <div className={styles.heading}>
          <h2 id={id}>{labels.title}</h2>
          <button type="button" className={styles.iconButton} aria-label={labels.close} onClick={close}>
            <X size={21} aria-hidden="true" />
          </button>
        </div>
        <div className={styles.stage}>
          <canvas ref={canvas} {...frames[ratio]} role="img"
            aria-label={`${labels.preview}: ${describeCard(card)}`} />
        </div>
        <div className={styles.controls}>
          <fieldset>
            <legend>{labels.layout}</legend>
            <div className={styles.layouts}>
              <label style={{ gridColumn: "1 / -1" }}>
                <input type="radio" name={`${id}-layout`} checked={design.layout === "Story"}
                  onChange={() => setDesign(previous => ({ ...previous, layout: "Story" }))} />
                <span style={{ flexDirection: "row", minHeight: 48 }}><Sparkles size={20}/>{storyLabel}</span>
              </label>
              {layouts.map(({ name, Icon }, i) => (
                <label key={name}>
                  <input type="radio" name={`${id}-layout`} checked={design.layout === name}
                    onChange={() => setDesign(previous => ({ ...previous, layout: name }))} />
                  <span style={{ textAlign: "center", lineHeight: 1.1 }}><Icon size={22} aria-hidden="true" />{labels.layouts[i]}</span>
                </label>
              ))}
            </div>
          </fieldset>
          {!original && <>
          <fieldset>
            <legend>{labels.color}</legend>
            <div className={styles.colors}>
              {palette.map((tone, i) => (
                <label key={tone.name} title={labels.colors[i]}>
                  <input type="radio" aria-label={labels.colors[i]} name={`${id}-color`} checked={design.tone === tone}
                    onChange={() => setDesign(previous => ({ ...previous, tone }))} />
                  <span style={{ backgroundColor: tone.color, color: tone.text }}>
                    {design.tone === tone && <Check size={19} strokeWidth={3} aria-hidden="true" />}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className={styles.photo}>
            <input ref={picker} type="file" hidden accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif"
              onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void addPhoto(file);
              }} />
            <button type="button" disabled={loadingPhoto} onClick={() => picker.current?.click()}>
              <ImagePlus size={18} aria-hidden="true" />
              {loadingPhoto ? labels.opening : design.photo ? labels.replace : labels.add}
            </button>
            {design.photo && <button type="button" className={styles.iconButton}
              aria-label={labels.remove} disabled={loadingPhoto}
              onClick={() => setDesign(previous => ({ ...previous, photo: undefined }))}>
              <X size={18} aria-hidden="true" />
            </button>}
          </div>
          </>}
        </div>
        <div className={styles.export}>
          <RatioPicker locale={locale} ratio={ratio} onRatioChange={onRatioChange} disabled={sharing}/>
          <button type="button" className={styles.apply}
            disabled={!ready || (original && !card.design)}
            onClick={() => {
              applyDesign(restore ? undefined : design);
              close();
            }}>
            {restore ? <><RotateCcw size={18} aria-hidden="true" /> {labels.restore}</> :
              <><Layers size={18} aria-hidden="true" /> {labels.apply}</>}
          </button>
          <div className={styles.actions}>
            <button type="button" disabled={!ready} onClick={download}>
              <Download size={18} aria-hidden="true" /> {labels.download}
            </button>
            {preview?.shareable && <button type="button" disabled={!ready} onClick={share}>
              <Share2 size={18} aria-hidden="true" /> {labels.share}
            </button>}
          </div>
          <p role="status">{message}</p>
        </div>
      </div>
    </dialog>
  );
}
