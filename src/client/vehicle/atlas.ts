import { DRAWING, TEXTURE, type Point } from '../../shared/page.ts';
import type { FaceDef, PropDef, VehicleDef } from '../../shared/vehicles/index.ts';
import {
  ARCH_GAP,
  HUB_RATIO,
  SPOKES,
  bounds,
  endWindow,
  flattenPath,
  longestSpan,
  pointInPolygon,
  type OutlineSpan,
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
/** Rims of train wheels. */
const STEEL = '#7d8493';
const UNDERSIDE = '#30323c';
const BED = '#4b4e5c';
const INK = '#23252d';
/** Top and bottom of a window. */
const GLASS = ['#7cc4ea', '#b5e2f7'] as const;
const DARK_GLASS = ['#2c3644', '#4d5c70'] as const;
/** How far a wrapped accent reaches onto the front, in mm. */
const WRAP = 4;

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
  return prop.lamp === true || prop.crank !== undefined || prop.page === 'none';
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

/** The face of a vehicle: its own, or one on the flat part of the front, below any glass. */
export function faceOf(def: VehicleDef, { outline, normals }: Silhouette): FaceDef | null {
  if (def.face) return def.face;
  const windows = def.windows.map((d) => flattenPath(d, 3)[0] ?? []);
  const nearArch = archTest(def);
  const glass =
    (def.wrapGlass && wrappedGlass(outline, normals, windows)?.span) ||
    endWindow(outline, normals, windows, 1, nearArch);
  const bottom = glass ? Math.max(outline[glass.from]!.y, outline[glass.to]!.y) : -Infinity;
  const front = longestSpan(outline, (p, i) => normals[i]!.x > 0.6 && p.y > bottom && !nearArch(p));
  if (!front) return null;
  const [a, b] = [outline[front.from]!.y, outline[front.to]!.y];
  const [top, height] = [Math.min(a, b), Math.abs(a - b)];
  const radius = Math.min(12, def.width * 0.17, Math.max(8, height * 0.36));
  // Rather a little over the edge than too close to the bumper.
  return { y: top + Math.max(radius * 0.5, height * 0.38), radius, z: def.width * 0.25 };
}

const archTest = (def: VehicleDef) => (p: Point) =>
  def.arches !== false &&
  def.wheels.some((w) => Math.hypot(p.x - w.x, p.y - w.y) < w.radius + ARCH_GAP + 0.6);

export function paintAtlas(
  def: VehicleDef,
  { outline, normals, arcs }: Silhouette,
  drawing: TexImageSource | null,
  shellWidth: number,
): HTMLCanvasElement {
  const source = drawing ? toCanvas(drawing) : plainDrawing(def, outline);
  if (drawing && def.livery) paintLivery(source, def, outline);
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

  const glassFront = def.wrapGlass ? wrappedGlass(outline, normals, windows) : null;
  const wrap = wrapColors(def, pixels, outline, normals);
  if (wrap.some(Boolean)) {
    // Between the wrapped edges is the body, of which there is nothing to see in the drawing there.
    const main = crayonColor(pixels, outline, 0.1, [wrappedShape(def)]);
    if (main)
      wrap.forEach((color, i) => {
        if (color) colors[i] = main;
      });
  }
  const edgeColors = colors.map((color, i) => glassFront?.edge(i) ?? wrap[i] ?? color);
  const rim = def.rail ? STEEL : TIRE;
  const wheelDiscs = def.wheels.map(({ x, y, radius }) => circle(x, y, radius));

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
  def.windows.forEach((d, i) => paintGlass(ctx, def, new Path2D(d), bounds(windows[i]!)));
  ctx.save();
  const outside = polygon(outline);
  outside.rect(0, 0, DRAWING.width, DRAWING.height);
  ctx.clip(outside, 'evenodd');
  paintEdge(ctx, outline, edgeColors, 14);
  ctx.restore();
  const swatches = [rim, BED];
  for (const prop of def.props ?? []) {
    const shapes = flattenPath(prop.path, 1.5);
    let crayon: Rgb | null = null;
    if (drawing && prop.page !== 'none') {
      const covered = prop.page === 'front' ? [] : [outline, ...(prop.crank ? wheelDiscs : [])];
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
  // A boat has portholes in its cabins, which should not get the color of a cabin left blank.
  if (def.boat)
    for (const { path } of def.accents ?? []) {
      ctx.save();
      ctx.clip(new Path2D(path));
      drawSource();
      ctx.restore();
    }
  paintEdge(ctx, outline, edgeColors, 3.2);
  for (const wheel of def.wheels) {
    disc(ctx, wheel, wheel.radius + (def.arches === false ? 0.6 : ARCH_GAP * 0.75));
    ctx.fillStyle = def.arches === false ? rim : TIRE;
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
    ctx.fillStyle = rim;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  swatches.forEach((color, i) => {
    const { x, y } = swatchPosition(i);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, SWATCH.size, SWATCH.size);
  });
  const face = faceOf(def, { outline, normals, arcs });
  if (face) paintEye(ctx);
  paintShell(
    ctx,
    def,
    face,
    { outline, normals, arcs },
    colors,
    wrap,
    windows,
    glassFront,
    shellWidth,
  );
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
  faceDef: FaceDef | null,
  { outline, normals, arcs }: Silhouette,
  colors: Rgb[],
  wrap: (Rgb | null)[],
  windows: Point[][],
  glassFront: GlassFront | null,
  shellWidth: number,
): void {
  const total = arcs[outline.length]!;
  const px = SIZE / total;
  const nearArch = archTest(def);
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

  outline.forEach((_, i) => {
    const color = wrap[i];
    if (!color) return;
    ctx.fillStyle = css(color);
    for (const y of [-2, shellWidth - WRAP])
      ctx.fillRect(arcs[i]! - 0.2, y, arcs[i + 1]! - arcs[i]! + 0.4, WRAP + 2);
  });
  if (def.display) paintDisplay(ctx, def.display, outline, normals, arcs, shellWidth);

  for (const direction of [1, -1] as const) {
    if (direction > 0 && faceDef && faceDef.x === undefined)
      paintFace(ctx, faceDef, outline, arcs, shellWidth);
    // Trains have glass only on the front of a unit; all other ends are coupled to something.
    if (def.boat || (def.rail && (def.rail.role !== 'unit' || direction < 0))) continue;
    const glass = glassFront?.span ?? endWindow(outline, normals, windows, direction, nearArch);
    if (glass && glassFront) {
      const x = arcs[glass.from]!;
      const box = { x, y: -2, width: arcs[glass.to + 1]! - x, height: shellWidth + 4 };
      const pane = new Path2D();
      pane.rect(box.x, box.y, box.width, box.height);
      paintGlass(ctx, def, pane, box, direction);
    } else if (glass) {
      const from = arcs[glass.from]! + 1.5;
      const length = arcs[glass.to]! - 1.5 - from;
      if (length > 6) {
        const pane = new Path2D();
        pane.roundRect(from, 5, length, shellWidth - 10, Math.min(7, length / 3));
        // Light at the top of the pane: the outline climbs at the back and descends at the front.
        paintGlass(
          ctx,
          def,
          pane,
          { x: from, y: 5, width: length, height: shellWidth - 10 },
          direction,
        );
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
    if (!face || (faceDef && direction > 0)) continue;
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
    if (direction > 0 && !def.rail) {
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
  def: VehicleDef,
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
  const [top, bottom] = def.darkGlass ? DARK_GLASS : GLASS;
  gradient.addColorStop(0, top);
  gradient.addColorStop(1, bottom);
  ctx.fillStyle = gradient;
  if (shell === 0) ctx.globalCompositeOperation = 'multiply';
  ctx.fillRect(x, y, width, height);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = `rgba(255,255,255,${def.darkGlass ? 0.2 : 0.5})`;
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

interface GlassFront {
  /** Outline indices, inclusive. */
  span: OutlineSpan;
  /** The color of the edge at an outline point, null where there is no glass. */
  edge(i: number): Rgb | null;
}

/** Where the window at the front edge continues around it. */
function wrappedGlass(outline: Point[], normals: Point[], windows: Point[][]): GlassFront | null {
  const front = (p: Point, i: number) => {
    const n = normals[i]!;
    return (
      n.x > 0.2 && windows.find((w) => pointInPolygon({ x: p.x - n.x * 2, y: p.y - n.y * 2 }, w))
    );
  };
  const span = longestSpan(outline, (p, i) => Boolean(front(p, i)));
  if (!span) return null;
  const box = bounds(front(outline[span.from]!, span.from) || []);
  const [top, bottom] = DARK_GLASS.map(hexToRgb) as [Rgb, Rgb];
  return {
    span,
    edge: (i) => {
      if (i < span.from || i > span.to) return null;
      const t = Math.min(1, Math.max(0, (outline[i]!.y - box.y) / box.height));
      return top.map((v, k) => v + (bottom[k]! - v) * t) as Rgb;
    },
  };
}

/** A dark sign above the windshield, with a sun for a destination. */
function paintDisplay(
  ctx: CanvasRenderingContext2D,
  { from, to }: { from: number; to: number },
  outline: Point[],
  normals: Point[],
  arcs: number[],
  shellWidth: number,
): void {
  const at = (y: number) => {
    const front = [...outline.keys()].filter((i) => normals[i]!.x > 0.3);
    const near = (i: number) => Math.abs(outline[i]!.y - y);
    return arcs[front.reduce((a, b) => (near(b) < near(a) ? b : a))]!;
  };
  const top = at(from);
  const height = at(to) - top;
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.roundRect(top, 5, height, shellWidth - 10, 2);
  ctx.fill();
  const x = top + height / 2;
  const y = shellWidth / 2;
  const radius = height * 0.2;
  ctx.fillStyle = ctx.strokeStyle = '#ffb52e';
  ctx.lineWidth = height * 0.1;
  ctx.lineCap = 'round';
  disc(ctx, { x, y }, radius);
  ctx.fill();
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const t = (i * Math.PI) / 4;
    ctx.moveTo(x + Math.cos(t) * radius * 1.55, y + Math.sin(t) * radius * 1.55);
    ctx.lineTo(x + Math.cos(t) * radius * 2.05, y + Math.sin(t) * radius * 2.05);
  }
  ctx.stroke();
}

function wrappedShape(def: VehicleDef): Point[] {
  const accent = def.accents?.find(({ wrap }) => wrap);
  return accent ? (flattenPath(accent.path, 3)[0] ?? []) : [];
}

/** Per outline point the color of the accent that wraps around the edge there, if any. */
function wrapColors(
  def: VehicleDef,
  pixels: ImageData,
  outline: Point[],
  normals: Point[],
): (Rgb | null)[] {
  const colors: (Rgb | null)[] = outline.map(() => null);
  const shape = wrappedShape(def);
  const color = shape.length ? crayonColor(pixels, shape, 0.1) : null;
  if (color) {
    outline.forEach((p, i) => {
      const n = normals[i]!;
      const inside = { x: p.x - n.x * 1.5, y: p.y - n.y * 1.5 };
      if (n.x > -0.1 && pointInPolygon(inside, shape)) colors[i] = color;
    });
  }
  return colors;
}

/** Gives the body and the accents their toy colors where nobody colored them in. */
function paintLivery(canvas: HTMLCanvasElement, def: VehicleDef, outline: Point[]): void {
  const { width, height } = canvas;
  const image = context(canvas).getImageData(0, 0, width, height);
  const layer = createCanvas(width, height);
  const ctx = context(layer);
  ctx.scale(width / DRAWING.width, height / DRAWING.height);
  const accents = (def.accents ?? []).map(({ path, color }) => ({
    shape: new Path2D(path),
    color,
  }));
  const covers = [
    ...def.windows.map((d) => new Path2D(d)),
    ...(def.props ?? []).filter((prop) => prop.page === 'front').map((p) => new Path2D(p.path)),
  ];
  const hubs = new Path2D();
  for (const { x, y, radius } of def.wheels) {
    hubs.moveTo(x + radius * HUB_RATIO, y);
    hubs.arc(x, y, radius * HUB_RATIO, 0, Math.PI * 2);
  }
  const parts = [
    { shape: polygon(outline), color: def.color },
    ...accents,
    ...(def.wheelColor ? [{ shape: hubs, color: def.wheelColor }] : []),
  ];
  parts.forEach(({ shape, color }, part) => {
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, DRAWING.width, DRAWING.height);
    ctx.fill(shape);
    ctx.globalCompositeOperation = 'destination-out';
    for (const cover of part ? [] : covers) ctx.fill(cover);
    for (const accent of accents.slice(part)) ctx.fill(accent.shape);
    const mask = ctx.getImageData(0, 0, width, height).data;
    const toy = hexToRgb(color);
    const { data } = image;
    const chroma = (o: number) => {
      const [r, g, b] = [data[o]!, data[o + 1]!, data[o + 2]!];
      return (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
    };
    let area = 0;
    let colored = 0;
    for (let o = 0; o < data.length; o += 4) {
      if (!mask[o + 3]) continue;
      area++;
      if (chroma(o) > 0.16) colored++;
    }
    if (colored > area * 0.1) return;
    for (let o = 0; o < data.length; o += 4) {
      if (!mask[o + 3]) continue;
      // A stray crayon line keeps its own color.
      const paper = (mask[o + 3]! / 255) * Math.max(0, 1 - chroma(o) / 0.3);
      for (let k = 0; k < 3; k++) data[o + k] = data[o + k]! * (1 - paper * (1 - toy[k]! / 255));
    }
  });
  context(canvas).putImageData(image, 0, 0);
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
    ctx.fillStyle = def.wheelColor ?? '#f4f1ea';
    disc(ctx, wheel, hub);
    ctx.fill();
    ctx.stroke();
    if (def.rail) {
      ctx.beginPath();
      for (const t of SPOKES) {
        ctx.moveTo(wheel.x + Math.cos(t) * hub * 0.28, wheel.y + Math.sin(t) * hub * 0.28);
        ctx.lineTo(wheel.x + Math.cos(t) * hub, wheel.y + Math.sin(t) * hub);
      }
      ctx.stroke();
      continue;
    }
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

function circle(x: number, y: number, r: number): Point[] {
  return Array.from({ length: 24 }, (_, i) => {
    const t = (i / 12) * Math.PI;
    return { x: x + r * Math.cos(t), y: y + r * Math.sin(t) };
  });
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
