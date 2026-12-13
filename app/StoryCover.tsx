import { useEffect, useRef } from "react";
import { drawStoryFrame, storyContext, storyLabel, type StoryCard } from "../lib/artwork";

export default function StoryCover({ card }: { card: StoryCard }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let current = true;
    // One finished frame, even with motion enabled. Only the player animates.
    document.fonts.ready.then(() => {
      if (!current || !canvas.current) return;
      const c = storyContext(canvas.current);
      if (c) drawStoryFrame(c, card, 1);
    });
    return () => { current = false; };
  }, [card]);

  return <canvas ref={canvas} width={360} height={640} role="img" aria-label={storyLabel(card)} />;
}
