/**
 * The paper that is drawn on: plain arrays of pixels, so that all of this also runs in the tests.
 *
 * There are two layers. Pens and fills go on the paint, which is opaque and starts out white.
 * Stickers lie on top of it, and on top of the printed lines, so filling a patch leaves them alone.
 */
export interface Art {
  width: number;
  height: number;
  /** How black each pixel of the printed lines is, 0 to 255. */
  lines: Uint8Array;
  /** The patch between the lines that a pixel belongs to, from 1. 0 is outside of the vehicle. */
  patches: Uint16Array;
  count: number;
}
export type Color = readonly [r: number, g: number, b: number];
interface Box {
  x0: number;
  y0: number;
  /** Exclusive. */
  x1: number;
  y1: number;
}
interface Step {
  box: Box;
  paint: Uint32Array;
  stickers: Uint32Array;
}

const WHITE: Color = [255, 255, 255];
/** Slivers between two lines are no patches of their own. In pixels. */
const SLIVER = 45;
/**
 * A saved drawing is one flat picture. Stickers in it are a tiny bit transparent, which nobody can
 * see, so that they can be told apart when the drawing is opened again.
 */
const STICKER_ALPHA = 254;
const MAX_STEPS = 60;
const MAX_UNDO_BYTES = 60_000_000;

/**
 * Reads the printed art from a rendering of it on a transparent background: opaque where the
 * vehicle is, black where the lines are.
 */
export function readArt(rgba: Uint8Array | Uint8ClampedArray, width: number, height: number): Art {
  const size = width * height;
  const lines = new Uint8Array(size);
  const patches = new Uint16Array(size);
  /** 0: open, 1: line, 2: outside. */
  const kind = new Uint8Array(size);
  for (let i = 0; i < size; i++) {
    const alpha = rgba[i * 4 + 3]!;
    lines[i] = Math.round(((255 - rgba[i * 4]!) * alpha) / 255);
    kind[i] = alpha < 128 ? 2 : lines[i]! > 110 ? 1 : 0;
  }

  const queue = new Int32Array(size);
  const around = (i: number, visit: (j: number) => void) => {
    const x = i % width;
    if (x > 0) visit(i - 1);
    if (x < width - 1) visit(i + 1);
    if (i >= width) visit(i - width);
    if (i < size - width) visit(i + width);
  };
  let count = 0;
  for (let start = 0; start < size; start++) {
    if (kind[start] !== 0 || patches[start] !== 0) continue;
    const id = ++count;
    let end = 1;
    queue[0] = start;
    patches[start] = id;
    for (let at = 0; at < end; at++)
      around(queue[at]!, (j) => {
        if (kind[j] !== 0 || patches[j] !== 0) return;
        patches[j] = id;
        queue[end++] = j;
      });
    if (end >= SLIVER) continue;
    for (let k = 0; k < end; k++) {
      kind[queue[k]!] = 1;
      patches[queue[k]!] = 0;
    }
    count--;
  }

  // Patches grow until they meet halfway under the lines, so no white is left along them.
  let end = 0;
  for (let i = 0; i < size; i++) if (patches[i] !== 0) queue[end++] = i;
  for (let at = 0; at < end; at++) {
    const i = queue[at]!;
    around(i, (j) => {
      if (patches[j] !== 0 || kind[j] === 2) return;
      patches[j] = patches[i]!;
      queue[end++] = j;
    });
  }
  return { width, height, lines, patches, count };
}

export class Sheet {
  readonly paint: Uint8ClampedArray<ArrayBuffer>;
  readonly stickers: Uint8ClampedArray<ArrayBuffer>;
  private readonly steps: Step[] = [];
  private bytes = 0;
  /** Everything before the action that is going on. */
  private readonly savedPaint: Uint32Array;
  private readonly savedStickers: Uint32Array;
  /** What the action that is going on has touched. */
  private touched: Box | null = null;
  /** What has changed since the last look at it. */
  private dirty: Box | null = null;

  constructor(readonly art: Art) {
    const size = art.width * art.height;
    this.paint = new Uint8ClampedArray(size * 4).fill(255);
    this.stickers = new Uint8ClampedArray(size * 4);
    this.savedPaint = new Uint32Array(size).fill(0xffffffff);
    this.savedStickers = new Uint32Array(size);
  }

  /** Continues with a picture that was made before: a scan, or what `flatten` gave. */
  load(picture: Uint8ClampedArray): void {
    const { patches } = this.art;
    for (let i = 0; i < patches.length; i++) {
      const o = i * 4;
      const inside = patches[i] !== 0;
      const sticker = inside && picture[o + 3] === STICKER_ALPHA;
      for (let k = 0; k < 3; k++) {
        this.paint[o + k] = inside && !sticker ? picture[o + k]! : 255;
        this.stickers[o + k] = sticker ? picture[o + k]! : 0;
      }
      this.stickers[o + 3] = sticker ? 255 : 0;
    }
    this.steps.length = this.bytes = 0;
    this.touched = null;
    this.save(this.all);
    this.dirty = this.all;
  }

  /** One picture of it all, as if it had been scanned. */
  flatten(): Uint8ClampedArray<ArrayBuffer> {
    const { lines } = this.art;
    const out = new Uint8ClampedArray(this.paint.length);
    for (let i = 0; i < lines.length; i++) {
      const o = i * 4;
      const cover = this.stickers[o + 3]! / 255;
      const light = 1 - lines[i]! / 255;
      for (let k = 0; k < 3; k++)
        out[o + k] = this.paint[o + k]! * light * (1 - cover) + this.stickers[o + k]! * cover;
      out[o + 3] = cover > 0.5 ? STICKER_ALPHA : 255;
    }
    return out;
  }

  /** What to draw again on the screen, if anything. */
  takeDirty(): { x: number; y: number; width: number; height: number } | null {
    const box = this.dirty;
    this.dirty = null;
    return box && { x: box.x0, y: box.y0, width: box.x1 - box.x0, height: box.y1 - box.y0 };
  }

  get canUndo(): boolean {
    return this.steps.length > 0;
  }

  /** Whether it is still a blank page. */
  get blank(): boolean {
    return (
      this.savedStickers.every((v) => v === 0) && this.savedPaint.every((v) => v === 0xffffffff)
    );
  }

  /** A stroke of the pen between two points; with null it erases, back to white paper. */
  stroke(
    from: { x: number; y: number },
    to: { x: number; y: number },
    radius: number,
    color: Color | null,
  ): void {
    const { width, height, patches } = this.art;
    const box = this.clip(
      Math.min(from.x, to.x) - radius - 1,
      Math.min(from.y, to.y) - radius - 1,
      Math.max(from.x, to.x) + radius + 2,
      Math.max(from.y, to.y) + radius + 2,
    );
    if (!box) return;
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const squared = dx * dx + dy * dy;
    const [r, g, b] = color ?? WHITE;
    for (let y = box.y0; y < Math.min(height, box.y1); y++)
      for (let x = box.x0; x < Math.min(width, box.x1); x++) {
        const i = y * width + x;
        if (patches[i] === 0) continue;
        const t = squared && ((x - from.x) * dx + (y - from.y) * dy) / squared;
        const along = Math.min(1, Math.max(0, t));
        const distance = Math.hypot(x - from.x - along * dx, y - from.y - along * dy);
        const cover = Math.min(1, radius + 0.5 - distance);
        if (cover <= 0) continue;
        const o = i * 4;
        this.mix(this.paint, o, r, g, b, cover);
        if (!color) this.stickers[o + 3] = this.stickers[o + 3]! * (1 - cover);
        else if (this.stickers[o + 3]! > 0) this.mix(this.stickers, o, r, g, b, cover);
      }
    this.touch(box);
  }

  /** Gives the whole patch between the printed lines one color. False if this is not on one. */
  fill(x: number, y: number, color: Color): boolean {
    const { width, patches } = this.art;
    const id = this.patchAt(x, y);
    if (!id) return false;
    const word = new Uint32Array(Uint8ClampedArray.from([...color, 255]).buffer)[0]!;
    const paint = new Uint32Array(this.paint.buffer);
    const box: Box = { x0: Infinity, y0: Infinity, x1: 0, y1: 0 };
    for (let i = 0; i < patches.length; i++) {
      if (patches[i] !== id) continue;
      paint[i] = word;
      const [px, py] = [i % width, Math.floor(i / width)];
      box.x0 = Math.min(box.x0, px);
      box.x1 = Math.max(box.x1, px + 1);
      box.y0 = Math.min(box.y0, py);
      box.y1 = Math.max(box.y1, py + 1);
    }
    this.touch(box);
    return true;
  }

  /** Puts a sticker with its middle here. What sticks out over the edge is cut off. */
  stamp(
    sticker: { data: Uint8ClampedArray; width: number; height: number },
    x: number,
    y: number,
  ): boolean {
    const { width, patches } = this.art;
    const left = Math.round(x - sticker.width / 2);
    const top = Math.round(y - sticker.height / 2);
    const box = this.clip(left, top, left + sticker.width, top + sticker.height);
    if (!box) return false;
    let stuck = false;
    for (let py = box.y0; py < box.y1; py++)
      for (let px = box.x0; px < box.x1; px++) {
        const i = py * width + px;
        const from = ((py - top) * sticker.width + px - left) * 4;
        const alpha = sticker.data[from + 3]! / 255;
        if (alpha === 0 || patches[i] === 0) continue;
        stuck = true;
        const o = i * 4;
        const below = this.stickers[o + 3]! / 255;
        const total = alpha + below * (1 - alpha);
        for (let k = 0; k < 3; k++)
          this.stickers[o + k] =
            (sticker.data[from + k]! * alpha + this.stickers[o + k]! * below * (1 - alpha)) / total;
        this.stickers[o + 3] = total * 255;
      }
    if (stuck) this.touch(box);
    return stuck;
  }

  /** Ends a stroke, a fill or a sticker, which becomes one step to undo. False if it did nothing. */
  commit(): boolean {
    const box = this.touched;
    this.touched = null;
    if (!box) return false;
    const step: Step = {
      box,
      paint: this.cut(this.savedPaint, box),
      stickers: this.cut(this.savedStickers, box),
    };
    this.steps.push(step);
    this.bytes += step.paint.byteLength * 2;
    while (this.steps.length > MAX_STEPS || this.bytes > MAX_UNDO_BYTES)
      this.bytes -= this.steps.shift()!.paint.byteLength * 2;
    this.save(box);
    return true;
  }

  /** Forgets about the action that is going on, when it turns out to be a pinch. */
  cancel(): void {
    const box = this.touched;
    this.touched = null;
    if (!box) return;
    this.paste(this.cut(this.savedPaint, box), box, this.paint);
    this.paste(this.cut(this.savedStickers, box), box, this.stickers);
    this.mark(box);
  }

  undo(): void {
    this.cancel();
    const step = this.steps.pop();
    if (!step) return;
    this.bytes -= step.paint.byteLength * 2;
    this.paste(step.paint, step.box, this.paint);
    this.paste(step.stickers, step.box, this.stickers);
    this.save(step.box);
    this.mark(step.box);
  }

  patchAt(x: number, y: number): number {
    const { width, height, patches } = this.art;
    const [px, py] = [Math.floor(x), Math.floor(y)];
    if (px < 0 || py < 0 || px >= width || py >= height) return 0;
    return patches[py * width + px]!;
  }

  private get all(): Box {
    return { x0: 0, y0: 0, x1: this.art.width, y1: this.art.height };
  }

  private mix(
    layer: Uint8ClampedArray,
    o: number,
    r: number,
    g: number,
    b: number,
    cover: number,
  ): void {
    layer[o] = layer[o]! + (r - layer[o]!) * cover;
    layer[o + 1] = layer[o + 1]! + (g - layer[o + 1]!) * cover;
    layer[o + 2] = layer[o + 2]! + (b - layer[o + 2]!) * cover;
  }

  private clip(x0: number, y0: number, x1: number, y1: number): Box | null {
    const box = {
      x0: Math.max(0, Math.floor(x0)),
      y0: Math.max(0, Math.floor(y0)),
      x1: Math.min(this.art.width, Math.ceil(x1)),
      y1: Math.min(this.art.height, Math.ceil(y1)),
    };
    return box.x1 > box.x0 && box.y1 > box.y0 ? box : null;
  }

  private touch(box: Box): void {
    this.touched = union(this.touched, box);
    this.mark(box);
  }
  private mark(box: Box): void {
    this.dirty = union(this.dirty, box);
  }

  private save(box: Box): void {
    this.paste(this.cut(new Uint32Array(this.paint.buffer), box), box, this.savedPaint);
    this.paste(this.cut(new Uint32Array(this.stickers.buffer), box), box, this.savedStickers);
  }
  private cut(from: Uint32Array, { x0, y0, x1, y1 }: Box): Uint32Array {
    const w = x1 - x0;
    const out = new Uint32Array(w * (y1 - y0));
    for (let y = y0; y < y1; y++) {
      const start = y * this.art.width + x0;
      out.set(from.subarray(start, start + w), (y - y0) * w);
    }
    return out;
  }
  private paste(
    pixels: Uint32Array,
    { x0, y0, x1, y1 }: Box,
    into: Uint32Array | Uint8ClampedArray<ArrayBuffer>,
  ): void {
    const target = into instanceof Uint32Array ? into : new Uint32Array(into.buffer);
    const w = x1 - x0;
    for (let y = y0; y < y1; y++)
      target.set(pixels.subarray((y - y0) * w, (y - y0 + 1) * w), y * this.art.width + x0);
  }
}

function union(a: Box | null, b: Box): Box {
  if (!a) return { ...b };
  return {
    x0: Math.min(a.x0, b.x0),
    y0: Math.min(a.y0, b.y0),
    x1: Math.max(a.x1, b.x1),
    y1: Math.max(a.y1, b.y1),
  };
}
