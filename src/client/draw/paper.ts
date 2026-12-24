import { DRAWING, TEXTURE, type Point } from '../../shared/page.ts';
import { lineArt } from '../../shared/pageSvg.ts';
import type { VehicleDef } from '../../shared/vehicles/index.ts';
import { readArt, Sheet, type Color } from './sheet.ts';

export type Tool =
  | { kind: 'pen'; color: Color }
  | { kind: 'fill'; color: Color }
  | { kind: 'eraser' }
  | { kind: 'sticker'; image: ImageData };

/** One thick size, in pixels of the drawing. */
const PEN = 13;
const ERASER = 20;
/** The printed lines stay sharp when zoomed in this much. */
const SHARP = 2;
const MAX_ZOOM = 7;
/** Space around the paper, in CSS pixels. */
const MARGIN = 10;
/** A finger that moved less than this did not mean to draw a line, in CSS pixels. */
const TAP = 12;

function makeCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('No 2D canvas available');
  return { canvas, ctx };
}

/** The printed vehicle, white with black lines, on nothing. */
function printArt(def: VehicleDef, scale: number) {
  const { canvas, ctx } = makeCanvas(TEXTURE.width * scale, TEXTURE.height * scale);
  ctx.scale(canvas.width / DRAWING.width, canvas.height / DRAWING.height);
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = '#000';
  for (const { d, fill, stroke } of lineArt(def)) {
    const path = new Path2D(d);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill(path);
    }
    if (stroke) {
      ctx.lineWidth = stroke;
      ctx.stroke(path);
    }
  }
  return { canvas, ctx };
}

/** Shows the sheet on a canvas, and turns fingers into strokes, fills, stickers and zooming. */
export class Paper {
  readonly sheet: Sheet;
  tool: Tool = { kind: 'pen', color: [0, 0, 0] };
  private readonly paint = makeCanvas(TEXTURE.width, TEXTURE.height);
  private readonly stickers = makeCanvas(TEXTURE.width, TEXTURE.height);
  private readonly lines: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  /** From pixels of the drawing to CSS pixels. */
  private scale = 0;
  private x = 0;
  private y = 0;
  private width = 0;
  private height = 0;
  private readonly fingers = new Map<number, Point>();
  private stroke: { id: number; last: Point; start: Point; moved: boolean } | null = null;
  /** Two fingers were down, so what is left of them does not draw. */
  private pinched = false;
  private frame = 0;
  private readonly listeners = new AbortController();
  private readonly observer: ResizeObserver;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    def: VehicleDef,
    /** Called after each change that can be undone. */
    private readonly onChange: (tool: Tool['kind']) => void,
  ) {
    const small = printArt(def, 1);
    const { data } = small.ctx.getImageData(0, 0, TEXTURE.width, TEXTURE.height);
    this.sheet = new Sheet(readArt(data, TEXTURE.width, TEXTURE.height));

    const print = printArt(def, SHARP);
    const pixels = print.ctx.getImageData(0, 0, print.canvas.width, print.canvas.height);
    for (let o = 0; o < pixels.data.length; o += 4) {
      const black = ((255 - pixels.data[o]!) * pixels.data[o + 3]!) / 255;
      pixels.data.set([0, 0, 0, black], o);
    }
    print.ctx.putImageData(pixels, 0, 0);
    this.lines = print.canvas;

    this.ctx = canvas.getContext('2d')!;
    const { signal } = this.listeners;
    const options = { signal, passive: false };
    canvas.addEventListener('pointerdown', (e) => this.down(e), options);
    canvas.addEventListener('pointermove', (e) => this.move(e), options);
    for (const type of ['pointerup', 'pointercancel'] as const)
      canvas.addEventListener(type, (e) => this.up(e, type === 'pointerup'), options);
    for (const type of ['touchstart', 'touchmove', 'gesturestart', 'contextmenu'])
      canvas.addEventListener(type, (e) => e.preventDefault(), options);
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoom(this.place(e), Math.exp(-e.deltaY * 0.002));
      },
      options,
    );
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    this.resize();
    this.show();
  }

  undo(): void {
    this.sheet.undo();
    this.show();
  }

  load(picture: Uint8ClampedArray): void {
    this.sheet.load(picture);
    this.show();
  }

  /** Everything back in view. */
  fit(): void {
    this.scale = this.smallest;
    this.pan(0, 0);
  }

  image(): ImageData {
    return new ImageData(this.sheet.flatten(), TEXTURE.width, TEXTURE.height);
  }

  /** Forgets fingers that are still down. */
  rest(): void {
    if (this.stroke) this.sheet.cancel();
    this.stroke = null;
    for (const id of this.fingers.keys())
      if (this.canvas.hasPointerCapture(id)) this.canvas.releasePointerCapture(id);
    this.fingers.clear();
    this.show();
  }

  dispose(): void {
    this.listeners.abort();
    this.observer.disconnect();
    cancelAnimationFrame(this.frame);
  }

  private get smallest(): number {
    return Math.max(
      0.01,
      Math.min(
        (this.width - MARGIN * 2) / TEXTURE.width,
        (this.height - MARGIN * 2) / TEXTURE.height,
      ),
    );
  }

  private resize(): void {
    const { clientWidth, clientHeight } = this.canvas;
    if (clientWidth === this.width && clientHeight === this.height) return;
    this.width = clientWidth;
    this.height = clientHeight;
    const ratio = Math.min(3, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(clientWidth * ratio);
    this.canvas.height = Math.round(clientHeight * ratio);
    this.fit();
    // At once: a canvas that changes size is empty until it is drawn on.
    this.draw();
  }

  private place(event: MouseEvent): Point {
    const box = this.canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }
  private onSheet({ x, y }: Point): Point {
    return { x: (x - this.x) / this.scale, y: (y - this.y) / this.scale };
  }

  private zoom(at: Point, factor: number): void {
    const before = this.onSheet(at);
    const least = this.smallest;
    this.scale = Math.min(least * MAX_ZOOM, Math.max(least, this.scale * factor));
    this.pan(at.x - before.x * this.scale - this.x, at.y - before.y * this.scale - this.y);
  }

  private pan(dx: number, dy: number): void {
    const settle = (at: number, size: number, room: number) =>
      size <= room - MARGIN * 2
        ? (room - size) / 2
        : Math.min(MARGIN, Math.max(room - size - MARGIN, at));
    this.x = settle(this.x + dx, TEXTURE.width * this.scale, this.width);
    this.y = settle(this.y + dy, TEXTURE.height * this.scale, this.height);
    this.request();
  }

  private down(event: PointerEvent): void {
    event.preventDefault();
    if (event.button > 0) return;
    this.canvas.setPointerCapture(event.pointerId);
    const at = this.place(event);
    this.fingers.set(event.pointerId, at);
    if (this.fingers.size > 1) {
      this.pinched = true;
      if (this.stroke) this.sheet.cancel();
      this.stroke = null;
      this.show();
      return;
    }
    this.pinched = false;
    const last = this.onSheet(at);
    this.stroke = { id: event.pointerId, last, start: at, moved: false };
    this.brush(last, last);
  }

  private move(event: PointerEvent): void {
    const before = this.fingers.get(event.pointerId);
    if (!before) return;
    event.preventDefault();
    const at = this.place(event);
    if (this.pinched) {
      const other = [...this.fingers].find(([id]) => id !== event.pointerId)?.[1];
      this.fingers.set(event.pointerId, at);
      if (!other || this.fingers.size !== 2) return;
      const apart = (p: Point) => Math.max(20, Math.hypot(p.x - other.x, p.y - other.y));
      const middle = { x: (before.x + other.x) / 2, y: (before.y + other.y) / 2 };
      this.zoom(middle, apart(at) / apart(before));
      this.pan((at.x - before.x) / 2, (at.y - before.y) / 2);
      return;
    }
    this.fingers.set(event.pointerId, at);
    const { stroke } = this;
    if (stroke?.id !== event.pointerId) return;
    if (Math.hypot(at.x - stroke.start.x, at.y - stroke.start.y) > TAP) stroke.moved = true;
    // Fast fingers report several points at once.
    const events = event.getCoalescedEvents?.() ?? [];
    for (const e of events.length ? events : [event]) {
      const next = this.onSheet(this.place(e));
      this.brush(stroke.last, next);
      stroke.last = next;
    }
  }

  private up(event: PointerEvent, meant: boolean): void {
    this.fingers.delete(event.pointerId);
    const { stroke, tool } = this;
    if (stroke?.id !== event.pointerId) return;
    this.stroke = null;
    if (!meant) {
      this.sheet.cancel();
      this.show();
      return;
    }
    // These wait until the finger is lifted: it could have been the first of two.
    if (!stroke.moved) {
      const { x, y } = this.onSheet(stroke.start);
      if (tool.kind === 'fill') this.sheet.fill(x, y, tool.color);
      else if (tool.kind === 'sticker') this.sheet.stamp(tool.image, x, y);
    }
    const changed = this.sheet.commit();
    this.show();
    if (changed) this.onChange(tool.kind);
  }

  private brush(from: Point, to: Point): void {
    const { tool } = this;
    if (tool.kind === 'pen') this.sheet.stroke(from, to, PEN, tool.color);
    else if (tool.kind === 'eraser') this.sheet.stroke(from, to, ERASER, null);
    else return;
    this.show();
  }

  /** Brings what changed on the sheet to the screen. */
  private show(): void {
    const box = this.sheet.takeDirty();
    if (box) {
      const { x, y, width, height } = box;
      for (const [layer, pixels] of [
        [this.paint, this.sheet.paint],
        [this.stickers, this.sheet.stickers],
      ] as const)
        layer.ctx.putImageData(
          new ImageData(pixels, TEXTURE.width, TEXTURE.height),
          0,
          0,
          x,
          y,
          width,
          height,
        );
    }
    this.request();
  }

  private request(): void {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.draw();
    });
  }

  private draw(): void {
    const { ctx, canvas, scale } = this;
    if (!this.width) return;
    const ratio = canvas.width / this.width;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(ratio * scale, 0, 0, ratio * scale, ratio * this.x, ratio * this.y);
    const { width, height } = TEXTURE;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.roundRect(-6, -6, width + 12, height + 12, 24);
    ctx.fill();
    ctx.drawImage(this.paint.canvas, 0, 0);
    ctx.drawImage(this.lines, 0, 0, width, height);
    ctx.drawImage(this.stickers.canvas, 0, 0);
  }
}
