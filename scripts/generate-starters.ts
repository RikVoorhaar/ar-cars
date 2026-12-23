/**
 * Writes public/starters/<id>.png, pages as a cheerful child with crayons might color them, and
 * town-<type>.png, neatly painted ones.
 */
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { Resvg } from '@resvg/resvg-js';
import { HUB_RATIO, bodyOutline, bounds, flattenPath } from '../src/shared/outline.ts';
import { DRAWING, TEXTURE, type Point } from '../src/shared/page.ts';
import { pageSvg } from '../src/shared/pageSvg.ts';
import { FLEET, STARTERS, TOWN_BUSES } from '../src/shared/starters.ts';
import { vehicleById, type VehicleDef, type VehicleType } from '../src/shared/vehicles/index.ts';

interface Crayons {
  body: string;
  /** A band of a second color along the bottom of the body. */
  trim: string;
  windows: string;
  hubs: string;
  /** In the order of the definition; left blank where missing. */
  accents?: string[];
  props: (string | null)[];
}

const CRAYONS: Partial<Record<VehicleType, Crayons>> = {
  comet: {
    body: '#1fb9b8',
    trim: '#1788b5',
    windows: '#8fd3f5',
    hubs: '#ff8f2e',
    accents: ['#ffe2a3', '#ff7f1f'],
    props: ['#7fd0f7', '#ff8a24'],
  },
  firetruck: {
    body: '#ea2f2b',
    trim: '#c91f3a',
    windows: '#7cc8f2',
    hubs: '#ffc21f',
    props: ['#ffbe1a', null, '#7d8492', '#2374e8'],
  },
  icecream: {
    body: '#ff8cc4',
    trim: '#9b6be0',
    windows: '#8fd6f5',
    hubs: '#46c9a2',
    props: ['#d98a3a', '#ffd9ea', '#e2222f', '#23b5a4', '#ffd23c'],
  },
};

/** Numbers from 0 to 1, the same on every run (mulberry32). */
function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

const toPath = (points: readonly Point[]) =>
  `M${points.map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join('L')}Z`;

/** The colored parts, without the printed lines. */
function crayonSvg(def: VehicleDef, crayons: Crayons, random: () => number): string {
  const masks: string[] = [];
  const layers: string[] = [];
  const jitter = (size: number) => (random() - 0.5) * size;

  const edge = (y: number) => {
    let line = `M0 ${DRAWING.height}`;
    for (let x = 0; x <= DRAWING.width; x += 3) line += `L${x} ${(y + jitter(4)).toFixed(2)}`;
    return `${line}V${DRAWING.height}Z`;
  };

  /** Zigzags back and forth over a shape, a little sloppy at the edges. */
  const color = (path: string, crayon: string, from = 0) => {
    const box = bounds(flattenPath(path, 2).flat());
    const id = `m${masks.length}`;
    masks.push(
      `<mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${DRAWING.width}" height="${DRAWING.height}">` +
        `<path d="${path}" fill="white" stroke="white" stroke-width="1.6"/></mask>`,
    );
    const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const reach = Math.hypot(box.width, box.height) / 2 + 2;
    const passes = [62, 74].map((angle, pass) => {
      let line = '';
      let side = 1;
      for (let x = -reach; x < reach; x += 1.7 + random() * 1.5) {
        line += `${line ? 'L' : 'M'}${(x + jitter(1.4)).toFixed(2)} ${(side * reach + jitter(6)).toFixed(2)}`;
        side = -side;
      }
      return (
        `<path d="${line}" transform="translate(${middle.x} ${middle.y}) rotate(${90 - angle + jitter(8)})" ` +
        `fill="none" stroke="${crayon}" stroke-width="${pass ? 1.6 : 2.5}" stroke-opacity="${pass ? 0.5 : 0.75}"/>`
      );
    });
    const start = from ? `<clipPath id="c${id}"><path d="${edge(from)}"/></clipPath>` : '';
    masks.push(start);
    layers.push(
      `<g mask="url(#${id})"><g${from ? ` clip-path="url(#c${id})"` : ''}>` +
        `<path d="${path}" fill="${crayon}" fill-opacity="0.3"/>${passes.join('')}</g></g>`,
    );
  };
  const blank = (path: string) => layers.push(`<path d="${path}" fill="white"/>`);
  const props = (front: boolean) =>
    def.props?.forEach((prop, i) => {
      if (prop.page === 'none' || (prop.page === 'front') !== front) return;
      blank(prop.path);
      const crayon = crayons.props[i];
      if (crayon) color(prop.path, crayon);
    });

  const body = toPath(bodyOutline(def, 1));
  props(false);
  blank(body);
  color(body, crayons.body);
  color(body, crayons.trim, Math.max(...def.wheels.map((w) => w.y)) - 6);
  for (const path of def.windows) {
    blank(path);
    color(path, crayons.windows);
  }
  props(true);
  def.accents?.forEach(({ path }, i) => {
    blank(path);
    const crayon = crayons.accents?.[i];
    if (crayon) color(path, crayon);
  });
  for (const { x, y, radius } of def.wheels) {
    const circle = (r: number) =>
      `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
    blank(circle(radius));
    color(circle(radius * HUB_RATIO), crayons.hubs);
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${DRAWING.width} ${DRAWING.height}" ` +
    `stroke-linejoin="round" stroke-linecap="round"><defs>${masks.join('')}</defs>` +
    `<path d="M0 0H${DRAWING.width}V${DRAWING.height}H0Z" fill="white"/>${layers.join('')}</svg>`
  );
}

function rasterize(svg: string): Uint8Array {
  const image = new Resvg(svg, { fitTo: { mode: 'width', value: TEXTURE.width } }).render();
  if (image.width !== TEXTURE.width || image.height !== TEXTURE.height)
    throw new Error(`Unexpected size ${image.width}x${image.height}`);
  return image.pixels;
}

/** Every part evenly in its toy color. */
function paintedSvg(def: VehicleDef): string {
  const fill = (path: string, color: string) => `<path d="${path}" fill="${color}"/>`;
  const wheel = (x: number, y: number, r: number, color: string) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
  const props = (front: boolean) =>
    (def.props ?? [])
      .filter((prop) => prop.page !== 'none' && (prop.page === 'front') === front)
      .map(({ path, color }) => fill(path, typeof color === 'string' ? color : color[0]!));
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${DRAWING.width} ${DRAWING.height}">`,
    fill(`M0 0H${DRAWING.width}V${DRAWING.height}H0Z`, 'white'),
    ...props(false),
    fill(toPath(bodyOutline(def, 1)), def.color),
    ...def.windows.map((path) => fill(path, 'white')),
    ...props(true),
    ...(def.accents ?? []).map(({ path, color }) => fill(path, color)),
    ...def.wheels.flatMap(({ x, y, radius }) => [
      wheel(x, y, radius, '#5b5f6b'),
      wheel(x, y, radius * HUB_RATIO, '#e4e6ea'),
      wheel(x, y, radius * HUB_RATIO * 0.28, '#9a9fab'),
    ]),
    '</svg>',
  ].join('');
}

function drawPainted(def: VehicleDef): Uint8Array {
  const painted = rasterize(paintedSvg(def));
  const printed = printedLines(def);
  return Uint8Array.from({ length: TEXTURE.width * TEXTURE.height * 3 }, (_, i) => {
    const o = Math.floor(i / 3) * 4 + (i % 3);
    return Math.round((painted[o]! * printed[o]!) / 255);
  });
}

/** What the printer puts in the drawing area. */
function printedLines(def: VehicleDef): Uint8Array {
  return rasterize(
    pageSvg(def)
      .replace(/ width="[^"]*" height="[^"]*"/, '')
      .replace(
        /viewBox="[^"]*"/,
        `viewBox="${DRAWING.x} ${DRAWING.y} ${DRAWING.width} ${DRAWING.height}"`,
      ),
  );
}

function drawStarter(def: VehicleDef, crayons: Crayons): Uint8Array {
  const random = createRandom(def.pageIndex + 1);
  const colored = rasterize(crayonSvg(def, crayons, random));
  const printed = printedLines(def);
  // Wax skips the small pits in the paper.
  const pits = Float32Array.from({ length: (TEXTURE.width * TEXTURE.height) / 4 }, random);
  const rgb = new Uint8Array(TEXTURE.width * TEXTURE.height * 3);
  for (let i = 0; i < TEXTURE.width * TEXTURE.height; i++) {
    const x = i % TEXTURE.width;
    const y = Math.floor(i / TEXTURE.width);
    const pit = pits[(y >> 1) * (TEXTURE.width >> 1) + (x >> 1)]!;
    const wax = pit > 0.86 ? 0.55 : pit > 0.6 ? 0.85 : 1;
    for (let k = 0; k < 3; k++) {
      const color = 255 - (255 - colored[i * 4 + k]!) * wax;
      rgb[i * 3 + k] = Math.round((color * printed[i * 4 + k]!) / 255);
    }
  }
  return rgb;
}

/** An 8-bit PNG with a palette, which is a third of the size of a true color one. */
function encodePng(rgb: Uint8Array, width: number, height: number): Uint8Array {
  // The most common colors on a coarse grid; everything else takes the nearest of those.
  const cells = new Map<number, [number, number, number, number]>();
  const cellOf = (i: number) =>
    ((rgb[i]! >> 3) << 10) | ((rgb[i + 1]! >> 3) << 5) | (rgb[i + 2]! >> 3);
  for (let i = 0; i < rgb.length; i += 3) {
    const cell = cells.get(cellOf(i)) ?? [0, 0, 0, 0];
    for (let k = 0; k < 3; k++) cell[k]! += rgb[i + k]!;
    cell[3]++;
    cells.set(cellOf(i), cell);
  }
  const palette = [...cells.values()]
    .sort((a, b) => b[3] - a[3])
    .slice(0, 256)
    .map((c) => [c[0] / c[3], c[1] / c[3], c[2] / c[3]].map(Math.round));
  const nearest = new Map<number, number>();
  const lookup = (i: number): number => {
    const cell = cellOf(i);
    let best = nearest.get(cell);
    if (best === undefined) {
      const distances = palette.map((c) =>
        c.reduce((sum, v, k) => sum + (v - rgb[i + k]!) ** 2, 0),
      );
      best = distances.indexOf(Math.min(...distances));
      nearest.set(cell, best);
    }
    return best;
  };
  const rows = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) rows[y * (width + 1) + 1 + x] = lookup((y * width + x) * 3);
  }

  const chunk = (type: string, data: Uint8Array) => {
    const content = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(Bun.hash.crc32(content));
    return Buffer.concat([length, content, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 3, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('PLTE', Buffer.from(palette.flat())),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const folder = fileURLToPath(new URL('../public/starters/', import.meta.url));
await mkdir(folder, { recursive: true });
const write = async (file: string, rgb: Uint8Array) => {
  const png = encodePng(rgb, TEXTURE.width, TEXTURE.height);
  await Bun.write(`${folder}${file}`, png);
  console.log(`public/starters/${file} ${Math.round(png.length / 1024)} KB`);
};
for (const { id, vehicleType } of STARTERS) {
  const def = vehicleById(vehicleType);
  const crayons = CRAYONS[vehicleType];
  if (!def || !crayons) throw new Error(`No crayons for ${vehicleType}`);
  await write(`${id}.png`, drawStarter(def, crayons));
}
for (const type of new Set([...TOWN_BUSES, ...FLEET].map((v) => v.vehicleType)))
  await write(`town-${type}.png`, drawPainted(vehicleById(type)!));
