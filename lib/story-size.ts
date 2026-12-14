export const ratios = ["9:16", "16:9", "1:1"] as const;
export type AspectRatio = typeof ratios[number];

// Equal pixel budgets: 2,073,600 px for stills, 921,600 px for video.
// All coordinates use the still size, including the pixel-aligned QR grid.
export const frames = {
  "9:16": { width: 1080, height: 1920 },
  "16:9": { width: 1920, height: 1080 },
  "1:1": { width: 1440, height: 1440 },
};

export function videoSize(ratio: AspectRatio) {
  const { width, height } = frames[ratio];
  return { width: width * 2 / 3, height: height * 2 / 3 };
}

export function canvasRatio(canvas: HTMLCanvasElement): AspectRatio {
  if (canvas.width > canvas.height) return "16:9";
  return canvas.width && canvas.width === canvas.height ? "1:1" : "9:16";
}
