import { DRAWING, TEXTURE, type Point } from '../../shared/page.ts';
import type { FaceDef, PropDef, VehicleDef } from '../../shared/vehicles/index.ts';
import {
  ARCH_GAP,
  HUB_RATIO,
  bounds,
  endWindow,
  flattenPath,
  longestSpan,
} from '../../shared/outline.ts';
import { crayonColor, shellColors, tintPaper, type Rgb } from './shellColors.ts';

/**
 * One texture holds the whole vehicle, so that body and wheels share a material:
 * the retouched drawing on top, below it the "shell" (roof, hood, front, back and underside,
 * unrolled along the outline), and swatches of plain color for treads, the truck bed and props.
 */
const SIZE = 768;
const PX = SIZE / DRAWING.width;
const DRAWING_HEIGHT = SIZE / 2;
const SHELL = { y: DRAWING_HEIGHT + 4, height: 164 };
/** Large enough not to bleed into each other when the vehicle is small on the screen. */
const SWATCH = { y: SHELL.y + SHELL.height + 4, size: 48, columns: 14 } as const;
const EYE = { x: SIZE - 94, y: SWATCH.y + 2, size: 92 } as const;
export const ATLAS = { width: SIZE, height: SIZE * 0.875 } as const;

const TIRE = '#2b2d36';
const UNDERSIDE = '#30323c';
const BED = '#4b4e5c';
const INK = '#23252d';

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
/** `x` and `y` run from -1 to 1 over the eye, y up. */
export function eyeUv(x: number, y: number): [number, number] {
  const at = (v: number) => EYE.size / 2 + (v * EYE.size) / 2;
  return [(EYE.x + at(x)) / ATLAS.width, 1 - (EYE.y + at(-y)) / ATLAS.height];
}
export const TREAD_UV = swatchUv(0);
export const BED_UV = swatchUv(1);
/** The plain color of a copy of a prop. */
export function propSwatchUv(def: VehicleDef, prop: number, copy: number): [number, number] {
  const before = def.props!.slice(0, prop).reduce((n, p) => n + colorsOf(p).length, 0);
  return swatchUv(2 + before + Math.min(copy, colorsOf(def.props![prop]!).length - 1));
}
/** Whether a prop is all one color, instead of showing the drawing on its sides. */
export function isFlatColored(prop: PropDef): boolean {
  return prop.lamp === true || prop.page === 'none';
}

function swatchPosition(index: number): { x: number; y: number } {
  return {
    x: (index % SWATCH.columns) * SWATCH.size,
    y: SWATCH.y + Math.floor(index / SWATCH.columns) * SWATCH.size,
  };
}
function swatchUv(index: number): [number, number] {
  const { x, y } = swatchPosition(index);
  return [(x + SWATCH.size / 2) / ATLAS.width, 1 - (y + SWATCH.size / 2) / ATLAS.height];
}
function colorsOf(prop: PropDef): string[] {
  return Array.isArray(prop.color) ? prop.color : [prop.color];
}

export function paintAtlas(
  def: VehicleDef,
  { outline, normals, arcs }: Silhouette,
  drawing: TexImageSource | null,
  shellWidth: number,
): HTMLCanvasElement {
  const source = drawing ? toCanvas(drawing) : plainDrawing(def, outline);
  const pixels = context(source).getImageData(0, 0, source.width, source.height);
  const windows = def.windows.map((d) => flattenPath(d, 3)[0] ?? []);
  // A cross or an awning near the edge says nothing about the color of the roof.
  const decoration = [
    ...(def.accents ?? []),
    ...(def.props ?? []).filter((prop) => prop.page === 'front'),
  ].map(({ path }) => flattenPath(path, 3)[0] ?? []);
  const sampled = shellColors(pixels, outline, normals, arcs, [...windows, ...decoration]);
  const colors = drawing
    ? tintPaper(sampled, crayonColor(pixels, null, 0.004) ?? hexToRgb(def.color))
    : sampled;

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
  ctx.save();
  const outside = polygon(outline);
  outside.rect(0, 0, DRAWING.width, DRAWING.height);
  ctx.clip(outside, 'evenodd');
  paintEdge(ctx, outline, colors, 14);
  ctx.restore();
  const swatches = [TIRE, BED];
  for (const prop of def.props ?? []) {
    const shapes = flattenPath(prop.path, 1.5);
    let crayon: Rgb | null = null;
    if (drawing && prop.page !== 'none') {
      const covered = prop.page === 'front' ? [] : outline;
      for (const shape of shapes) crayon ??= crayonColor(pixels, shape, 0.1, covered);
    }
    if (!isFlatColored(prop)) {
      ctx.save();
      if (prop.page !== 'front') ctx.clip(outside, 'evenodd');
      paintProp(ctx, prop, shapes, crayon, drawSource);
      ctx.restore();
    }
    swatches.push(...colorsOf(prop).map((color) => (crayon ? css(crayon) : color)));
  }
  paintEdge(ctx, outline, colors, 3.2);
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

  swatches.forEach((color, i) => {
    const { x, y } = swatchPosition(i);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, SWATCH.size, SWATCH.size);
  });
  if (def.face) paintEye(ctx);
  paintShell(ctx, def, { outline, normals, arcs }, colors, windows, shellWidth);
  return canvas;
}

/** Restores what the edge covered, fills in the toy color if left blank and hides the outline. */
function paintProp(
  ctx: CanvasRenderingContext2D,
  prop: PropDef,
  shapes: Point[][],
  crayon: Rgb | null,
  drawSource: () => void,
): void {
  const color = crayon ? css(crayon) : colorsOf(prop)[0]!;
  for (const shape of shapes) {
    const path = polygon(shape);
    ctx.save();
    ctx.clip(path);
    drawSource();
    if (!crayon) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.fillStyle = color;
      ctx.fill(path);
    }
    ctx.restore();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = color;
    ctx.stroke(path);
  }
}

/** A friendly eye that fills its patch: white, a big iris and a twinkle. */
function paintEye(ctx: CanvasRenderingContext2D): void {
  const { size } = EYE;
  const dot = (x: number, y: number, radius: number, color: string) => {
    ctx.fillStyle = color;
    disc(ctx, { x: EYE.x + size * x, y: EYE.y + size * y }, size * radius);
    ctx.fill();
  };
  ctx.fillStyle = INK;
  ctx.fillRect(EYE.x, EYE.y, size, size);
  dot(0.5, 0.5, 0.45, '#ffffff');
  dot(0.5, 0.52, 0.29, '#7a4a2b');
  dot(0.5, 0.52, 0.2, INK);
  dot(0.41, 0.41, 0.09, '#ffffff');
}

/** Follows the outline with the shell color at each spot, to hide the printed line or the paper. */
function paintEdge(
  ctx: CanvasRenderingContext2D,
  outline: Point[],
  colors: Rgb[],
  width: number,
): void {
  ctx.lineCap = 'round';
  ctx.lineWidth = width;
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length]!;
    ctx.strokeStyle = css(colors[i]!);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();
  });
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
    const glass = endWindow(outline, normals, windows, direction, nearArch);
    if (glass) {
      const from = arcs[glass.from]! + 1.5;
      const length = arcs[glass.to]! - 1.5 - from;
      if (length > 6) {
        const pane = new Path2D();
        pane.roundRect(from, 5, length, shellWidth - 10, Math.min(7, length / 3));
        // Light at the top of the pane: the outline climbs at the back and descends at the front.
        paintGlass(ctx, pane, { x: from, y: 5, width: length, height: shellWidth - 10 }, direction);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2;
        ctx.stroke(pane);
      }
    }

    // Lights on the part that faces straight ahead, below any glass.
    const glassBottom = glass ? Math.max(outline[glass.from]!.y, outline[glass.to]!.y) : -Infinity;
    const face = longestSpan(
      outline,
      (p, i) => normals[i]!.x * direction > 0.7 && p.y > glassBottom + 2 && !nearArch(p),
    );
    if (def.face && direction > 0) {
      paintFace(ctx, def.face, outline, arcs, shellWidth);
      continue;
    }
    if (!face) continue;
    const from = arcs[face.from]!;
    const length = arcs[face.to]! - from;
    const radius = Math.min(8, length * 0.24, shellWidth * 0.14);
    const center = from + length * (direction > 0 ? 0.36 : 0.64);
    for (const side of [0.18, 0.82]) {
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
      ctx.strokeStyle = INK;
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

/** Closed eyelids, which show when the eyes blink, and an open, laughing mouth. */
function paintFace(
  ctx: CanvasRenderingContext2D,
  face: FaceDef,
  outline: Point[],
  arcs: number[],
  shellWidth: number,
): void {
  const front = [...outline.keys()].filter((i) => Math.abs(outline[i]!.y - face.y) < 2.5);
  const at = arcs[front.reduce((a, b) => (outline[b]!.x > outline[a]!.x ? b : a))]!;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    const z = shellWidth / 2 + side * face.z;
    ctx.moveTo(at, z - face.radius * 0.8);
    ctx.quadraticCurveTo(at + face.radius * 0.5, z, at, z + face.radius * 0.8);
    ctx.stroke();
  }
  const mouth = at + face.radius * 0.75;
  const half = face.z * 0.75;
  ctx.beginPath();
  ctx.moveTo(mouth, shellWidth / 2 - half);
  ctx.quadraticCurveTo(mouth + 3, shellWidth / 2, mouth, shellWidth / 2 + half);
  ctx.quadraticCurveTo(mouth + 20, shellWidth / 2, mouth, shellWidth / 2 - half);
  ctx.closePath();
  ctx.fillStyle = '#8c2f45';
  ctx.fill();
  ctx.stroke();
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
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.lineWidth = 1.2;
  ctx.fillStyle = def.color;
  ctx.fill(polygon(outline));
  for (const d of def.windows) {
    ctx.fillStyle = '#fff';
    ctx.fill(new Path2D(d));
    ctx.stroke(new Path2D(d));
  }
  ctx.fillStyle = '#fff';
  for (const prop of def.props ?? []) if (prop.page === 'front') ctx.fill(new Path2D(prop.path));
  for (const d of def.details) ctx.stroke(new Path2D(d));
  for (const { path, color } of def.accents ?? []) {
    ctx.fillStyle = color;
    ctx.fill(new Path2D(path));
    ctx.stroke(new Path2D(path));
  }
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

function hexToRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
}
const css = (c: Rgb) => `rgb(${c.map(Math.round).join(',')})`;
