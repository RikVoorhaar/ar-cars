import { DRAWING, TEXTURE, type Point } from '../../shared/page.ts';
import type { VehicleDef } from '../../shared/vehicles/index.ts';
import {
  ARCH_GAP,
  HUB_RATIO,
  bounds,
  endWindow,
  flattenPath,
  longestSpan,
} from '../../shared/outline.ts';
import { shellColors, type Rgb } from './shellColors.ts';

/**
 * One texture holds the whole vehicle, so that body and wheels share a material:
 * the retouched drawing on top, below it the "shell" (roof, hood, front, back and underside,
 * unrolled along the outline), and a dark patch for the tire treads.
 */
const SIZE = 768;
const PX = SIZE / DRAWING.width;
const DRAWING_HEIGHT = SIZE / 2;
const SHELL = { y: DRAWING_HEIGHT + 4, height: 164 };
export const ATLAS = { width: SIZE, height: SIZE * 0.75 } as const;

const TIRE = '#2b2d36';
const UNDERSIDE = '#30323c';
const PLAIN_COLORS = ['#ff6b5e', '#ffc93c', '#4fb4f0', '#6fcf6a', '#f58ac0', '#a884ee'];

export interface Silhouette {
  outline: Point[];
  normals: Point[];
  /** See arcLengths(). */
  arcs: number[];
}

/** Texture coordinates of a point on the drawing. */
export function drawingUv(p: Point): [number, number] {
  return [(p.x * PX) / ATLAS.width, 1 - (p.y * PX) / ATLAS.height];
}
/** `along` is the fraction of the outline's length, `across` runs from 0 to 1 over the width. */
export function shellUv(along: number, across: number): [number, number] {
  return [along, 1 - (SHELL.y + 2 + across * (SHELL.height - 4)) / ATLAS.height];
}
export const TREAD_UV: [number, number] = [0.5, 1 - (ATLAS.height - 10) / ATLAS.height];

export function paintAtlas(
  def: VehicleDef,
  { outline, normals, arcs }: Silhouette,
  drawing: TexImageSource | null,
  shellWidth: number,
): HTMLCanvasElement {
  const source = drawing ? toCanvas(drawing) : plainDrawing(def, outline);
  const pixels = context(source).getImageData(0, 0, source.width, source.height);
  const windows = def.windows.map((d) => flattenPath(d, 3)[0] ?? []);
  const colors = shellColors(pixels, outline, normals, arcs, windows);

  const canvas = createCanvas(ATLAS.width, ATLAS.height);
  const ctx = context(canvas);
  ctx.fillStyle = TIRE;
  ctx.fillRect(0, 0, ATLAS.width, ATLAS.height);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, SIZE, DRAWING_HEIGHT);
  ctx.clip();
  ctx.scale(PX, PX);
  const drawSource = () => ctx.drawImage(source, 0, 0, DRAWING.width, DRAWING.height);
  drawSource();
  def.windows.forEach((d, i) => paintGlass(ctx, new Path2D(d), bounds(windows[i]!)));
  paintEdge(ctx, outline, colors);
  for (const wheel of def.wheels) {
    disc(ctx, wheel, wheel.radius + ARCH_GAP * 0.75);
    ctx.fillStyle = TIRE;
    ctx.fill();
    ctx.save();
    disc(ctx, wheel, wheel.radius - 0.5);
    ctx.clip();
    drawSource();
    ctx.restore();
    // Dark rubber; crayon shimmers through a little.
    disc(ctx, wheel, wheel.radius);
    ctx.arc(wheel.x, wheel.y, wheel.radius * HUB_RATIO, 0, Math.PI * 2, true);
    ctx.globalAlpha = 0.8;
    ctx.fillStyle = TIRE;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  paintShell(ctx, def, { outline, normals, arcs }, colors, windows, shellWidth);
  return canvas;
}

/** Replaces the printed outline, and the paper around it, by the shell color at that spot. */
function paintEdge(ctx: CanvasRenderingContext2D, outline: Point[], colors: Rgb[]): void {
  const outside = polygon(outline);
  outside.rect(0, 0, DRAWING.width, DRAWING.height);
  const stroke = (width: number) => {
    ctx.lineWidth = width;
    outline.forEach((p, i) => {
      const q = outline[(i + 1) % outline.length]!;
      ctx.strokeStyle = css(colors[i]!);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
    });
  };
  ctx.lineCap = 'round';
  ctx.save();
  ctx.clip(outside, 'evenodd');
  stroke(14);
  ctx.restore();
  stroke(3.2);
}

function paintShell(
  ctx: CanvasRenderingContext2D,
  def: VehicleDef,
  { outline, normals, arcs }: Silhouette,
  colors: Rgb[],
  windows: Point[][],
  shellWidth: number,
): void {
  const total = arcs[outline.length]!;
  const px = SIZE / total;
  const nearArch = (p: Point) =>
    def.wheels.some((w) => Math.hypot(p.x - w.x, p.y - w.y) < w.radius + ARCH_GAP + 0.6);
  outline.forEach((p, i) => {
    ctx.fillStyle = normals[i]!.y > 0.75 || nearArch(p) ? UNDERSIDE : css(colors[i]!);
    ctx.fillRect(
      Math.floor(arcs[i]! * px),
      SHELL.y,
      Math.ceil((arcs[i + 1]! - arcs[i]!) * px) + 1,
      SHELL.height,
    );
  });

  // From here on: x along the outline and y across the width, both in mm.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, SHELL.y, SIZE, SHELL.height);
  ctx.clip();
  ctx.translate(0, SHELL.y + 2);
  ctx.scale(px, (SHELL.height - 4) / shellWidth);

  for (const direction of [1, -1] as const) {
    const glass = endWindow(outline, normals, windows, direction);
    if (glass) {
      const from = arcs[glass.from]! + 1.5;
      const length = arcs[glass.to]! - 1.5 - from;
      if (length > 6) {
        const pane = new Path2D();
        pane.roundRect(from, 5, length, shellWidth - 10, Math.min(7, length / 3));
        // Light at the top of the pane: the outline climbs at the back and descends at the front.
        paintGlass(ctx, pane, { x: from, y: 5, width: length, height: shellWidth - 10 }, direction);
        ctx.strokeStyle = '#23252d';
        ctx.lineWidth = 1.2;
        ctx.stroke(pane);
      }
    }

    // Lights on the part that faces straight ahead, below any glass.
    const glassBottom = glass ? Math.max(outline[glass.from]!.y, outline[glass.to]!.y) : -Infinity;
    const face = longestSpan(
      outline,
      (p, i) => normals[i]!.x * direction > 0.7 && p.y > glassBottom + 2,
    );
    if (!face) continue;
    const from = arcs[face.from]!;
    const length = arcs[face.to]! - from;
    const radius = Math.min(8, length * 0.24);
    const center = from + length * (direction > 0 ? 0.36 : 0.64);
    for (const side of [0.17, 0.83]) {
      const light = new Path2D();
      if (direction > 0) light.arc(center, side * shellWidth, radius, 0, Math.PI * 2);
      else
        light.roundRect(
          center - radius * 0.7,
          side * shellWidth - radius,
          radius * 1.4,
          radius * 2,
          radius * 0.4,
        );
      ctx.fillStyle = direction > 0 ? '#fff3b8' : '#f0483e';
      ctx.fill(light);
      ctx.strokeStyle = '#23252d';
      ctx.lineWidth = 1.2;
      ctx.stroke(light);
    }
    if (direction > 0) {
      // The grille is a smile. Larger x is lower on the car's nose.
      ctx.beginPath();
      ctx.moveTo(center + radius * 0.5, shellWidth * 0.34);
      ctx.quadraticCurveTo(
        center + radius * 2,
        shellWidth / 2,
        center + radius * 0.5,
        shellWidth * 0.66,
      );
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Tints a window like glass, keeping any crayon on it visible, and adds a glare. */
function paintGlass(
  ctx: CanvasRenderingContext2D,
  pane: Path2D,
  box: { x: number; y: number; width: number; height: number },
  /** 0: upright pane on the side; 1/-1: pane on the shell whose top is at low/high x. */
  shell: 0 | 1 | -1 = 0,
): void {
  const { x, y, width, height } = box;
  ctx.save();
  ctx.clip(pane);
  const gradient =
    shell === 0
      ? ctx.createLinearGradient(0, y, 0, y + height)
      : ctx.createLinearGradient(shell > 0 ? x : x + width, 0, shell > 0 ? x + width : x, 0);
  gradient.addColorStop(0, '#7cc4ea');
  gradient.addColorStop(1, '#b5e2f7');
  ctx.fillStyle = gradient;
  if (shell === 0) ctx.globalCompositeOperation = 'multiply';
  ctx.fillRect(x, y, width, height);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  const band = (at: number, size: number) => {
    ctx.beginPath();
    if (shell === 0) {
      ctx.moveTo(x + width * at + height * 0.4, y);
      ctx.lineTo(x + width * (at + size) + height * 0.4, y);
      ctx.lineTo(x + width * (at + size), y + height);
      ctx.lineTo(x + width * at, y + height);
    } else {
      ctx.moveTo(x, y + height * at + width * 0.4);
      ctx.lineTo(x, y + height * (at + size) + width * 0.4);
      ctx.lineTo(x + width, y + height * (at + size));
      ctx.lineTo(x + width, y + height * at);
    }
    ctx.fill();
  };
  band(0.2, 0.16);
  band(0.42, 0.06);
  ctx.restore();
}

/** Stands in for a scan: the page as if neatly colored with one marker. */
function plainDrawing(def: VehicleDef, outline: Point[]): HTMLCanvasElement {
  const canvas = createCanvas(TEXTURE.width, TEXTURE.height);
  const ctx = context(canvas);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(canvas.width / DRAWING.width, canvas.height / DRAWING.height);
  ctx.fillStyle = PLAIN_COLORS[def.pageIndex % PLAIN_COLORS.length]!;
  ctx.fill(polygon(outline));
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.lineWidth = 1.2;
  for (const d of def.windows) {
    ctx.fillStyle = '#fff';
    ctx.fill(new Path2D(d));
    ctx.stroke(new Path2D(d));
  }
  for (const d of def.details) ctx.stroke(new Path2D(d));
  for (const wheel of def.wheels) {
    const hub = wheel.radius * HUB_RATIO;
    ctx.fillStyle = '#f4f1ea';
    disc(ctx, wheel, hub);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#8b8f9c';
    for (let i = 0; i < 5; i++) {
      const t = (i * 2 * Math.PI) / 5;
      disc(
        ctx,
        { x: wheel.x + hub * 0.64 * Math.cos(t), y: wheel.y + hub * 0.64 * Math.sin(t) },
        hub * 0.13,
      );
      ctx.fill();
    }
    disc(ctx, wheel, hub * 0.28);
    ctx.fill();
  }
  return canvas;
}

function toCanvas(drawing: TexImageSource): HTMLCanvasElement {
  const canvas = createCanvas(TEXTURE.width, TEXTURE.height);
  const ctx = context(canvas);
  if (drawing instanceof ImageData) {
    if (drawing.width === canvas.width && drawing.height === canvas.height) {
      ctx.putImageData(drawing, 0, 0);
      return canvas;
    }
    const raw = createCanvas(drawing.width, drawing.height);
    context(raw).putImageData(drawing, 0, 0);
    drawing = raw;
  }
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(drawing, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  // The pixels are read back once, so keep these canvases off the GPU.
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('No 2D canvas available');
  return ctx;
}

function disc(ctx: CanvasRenderingContext2D, center: Point, radius: number): void {
  ctx.beginPath();
  ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
}

function polygon(points: readonly Point[]): Path2D {
  const path = new Path2D();
  points.forEach((p, i) => (i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)));
  path.closePath();
  return path;
}

const css = (c: Rgb) => `rgb(${c.map(Math.round).join(',')})`;
