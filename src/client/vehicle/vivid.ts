/** How much stronger the colors get, and how much deeper. */
const SATURATION = 1.75;
const DEPTH = 1.2;
/** Below the first chroma a pixel is paper, shadow or printed line; above the second it is ink. */
const NEUTRAL = 14;
const INK = 50;

/**
 * Makes the colors of a scan as bright as felt-tip pens look on paper, in place. The camera washes
 * them out. White, gray and black stay as they are.
 */
export function vivid(data: Uint8ClampedArray): void {
  for (let o = 0; o < data.length; o += 4) {
    const r = data[o]!;
    const g = data[o + 1]!;
    const b = data[o + 2]!;
    const chroma = Math.max(r, g, b) - Math.min(r, g, b);
    if (chroma <= NEUTRAL) continue;
    const t = Math.min(1, (chroma - NEUTRAL) / (INK - NEUTRAL));
    const luma = r * 0.299 + g * 0.587 + b * 0.114;
    const saturation = 1 + (SATURATION - 1) * t;
    const depth = 1 + (DEPTH - 1) * t;
    for (let k = 0; k < 3; k++) {
      const v = Math.min(255, Math.max(0, luma + (data[o + k]! - luma) * saturation));
      data[o + k] = 255 * (v / 255) ** depth;
    }
  }
}

/** A brighter copy of a scanned drawing. */
export function vividDrawing(image: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('No 2D canvas available');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  vivid(pixels.data);
  ctx.putImageData(pixels, 0, 0);
  return canvas;
}
