import { Resvg } from '@resvg/resvg-js';
import { pageSvg } from '../../src/shared/pageSvg.ts';
import { DRAWING, MARKER_ORIGINS, MARKER_SIZE, PAGE } from '../../src/shared/page.ts';
import type { VehicleDef } from '../../src/shared/vehicles/index.ts';
import { between, pick, random } from './image.ts';
import type { Random } from './image.ts';

/** Solid squares of known color inside the drawing, in page millimetres. */
export const PATCH = 11;
export const PATCHES = [
  '#d8322c',
  '#f08a24',
  '#f6d32e',
  '#3f9b45',
  '#2d64b8',
  '#7c3f98',
  '#7a4a28',
  '#f29ab8',
  '#8ec9ec',
  '#808080',
].map((color, i) => ({
  rgb: [1, 3, 5].map((k) => Number.parseInt(color.slice(k, k + 2), 16)) as [number, number, number],
  color,
  x: DRAWING.x + 45 + (i % 5) * 32,
  y: DRAWING.y + 45 + Math.floor(i / 5) * 20,
}));

export interface PageOptions {
  seed: number;
  scribbles?: number;
  /** Scribbles that run up to and slightly over the edges of the markers. */
  nearMarkers?: number;
  patches?: boolean;
  /** Extra SVG on top of everything. */
  overlay?: string;
  /** Printed page to start from; for tests with broken pages. */
  svg?: string;
  /** Paste something over this marker. */
  cover?: { corner: number; amount: number };
}

const CRAYONS = [...PATCHES.map((p) => p.color), '#1c1c1c', '#1d3f8f', '#155a2b'];

function scribble(r: Random, cx: number, cy: number, w: number, h: number): string {
  const angle = between(r, 0, Math.PI);
  let d = '';
  const strokes = Math.round(between(r, 5, 26));
  for (let i = 0; i < strokes; i++) {
    const along = (i / strokes - 0.5) * w;
    const across = (i % 2 ? 0.5 : -0.5) * h * between(r, 0.6, 1.1);
    const x = cx + along * Math.cos(angle) - across * Math.sin(angle) + between(r, -2, 2);
    const y = cy + along * Math.sin(angle) + across * Math.cos(angle) + between(r, -2, 2);
    d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return `<path d="${d}" fill="none" stroke="${pick(r, CRAYONS)}" stroke-width="${between(r, 1.5, 6).toFixed(1)}"
    stroke-linejoin="round" stroke-linecap="round" opacity="${between(r, 0.65, 0.95).toFixed(2)}"/>`;
}

export interface Raster {
  width: number;
  height: number;
  data: Uint8Array;
  pxPerMm: number;
}

export function renderPage(def: VehicleDef, options: PageOptions): Raster {
  const r = random(options.seed);
  const layers: string[] = [];
  for (let i = 0; i < (options.scribbles ?? 0); i++) {
    layers.push(
      scribble(
        r,
        between(r, DRAWING.x - 5, DRAWING.x + DRAWING.width + 5),
        between(r, DRAWING.y - 5, DRAWING.y + DRAWING.height + 5),
        between(r, 15, 90),
        between(r, 10, 45),
      ),
    );
  }
  for (let i = 0; i < (options.nearMarkers ?? 0); i++) {
    const o = pick(r, MARKER_ORIGINS);
    // Along the side of the marker that faces the drawing, overlapping it by up to about 2 mm.
    const below = o.y < PAGE.height / 2;
    layers.push(
      scribble(
        r,
        o.x + between(r, 0, MARKER_SIZE),
        below ? o.y + MARKER_SIZE + 5 : o.y - 5,
        between(r, 8, 25),
        8,
      ),
    );
  }
  if (options.patches) {
    for (const p of PATCHES) {
      layers.push(
        `<rect x="${p.x - PATCH / 2}" y="${p.y - PATCH / 2}" width="${PATCH}" height="${PATCH}" fill="${p.color}"/>`,
      );
    }
  }
  if (options.cover) {
    const o = MARKER_ORIGINS[options.cover.corner]!;
    const w = MARKER_SIZE * options.cover.amount;
    layers.push(
      `<rect x="${o.x - 4}" y="${o.y - 4}" width="${w + 4}" height="${MARKER_SIZE + 8}" rx="4" fill="#d9a184"/>`,
    );
  }
  if (options.overlay) layers.push(options.overlay);
  const pxPerMm = 5;
  const svg = (options.svg ?? pageSvg(def)).replace('</svg>', `${layers.join('')}</svg>`);
  const image = new Resvg(svg, { fitTo: { mode: 'width', value: PAGE.width * pxPerMm } }).render();
  return { width: image.width, height: image.height, data: image.pixels, pxPerMm };
}
