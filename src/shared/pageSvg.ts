import aruco from 'js-aruco2';
import { HUB_RATIO, SPOKES, bodyOutline } from './outline.ts';
import { DRAWING, MARKER_DICTIONARY, MARKER_ORIGINS, MARKER_SIZE, PAGE, markerId } from './page.ts';
import type { VehicleDef } from './vehicles/index.ts';

/** One shape on the page. `d` is absolute SVG path data in page millimetres. */
export interface PageShape {
  d: string;
  fill?: 'black' | 'white';
  /** Black outline width in mm. */
  stroke?: number;
}

const OUTLINE = 1.2;
const FINE = 0.9;

export const PAGE_TITLE = { x: PAGE.width / 2, y: PAGE.height - 14, size: 4 } as const;

/** Everything on a page except the title, in drawing order. The SVG and the PDF are both made from this. */
export function pageShapes(def: VehicleDef): PageShape[] {
  return [
    ...MARKER_ORIGINS.map((_, corner) =>
      markerShapes(markerId(def.pageIndex, corner), corner),
    ).flat(),
    ...drawingShapes(def),
  ];
}

/** Black and white A4 landscape coloring page. */
export function pageSvg(def: VehicleDef): string {
  const shapes = pageShapes(def).map(
    ({ d, fill, stroke }) =>
      `<path d="${d}" fill="${fill ?? 'none'}"${stroke ? ` stroke="black" stroke-width="${stroke}"` : ''}/>`,
  );
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE.width}mm" height="${PAGE.height}mm" ` +
      `viewBox="0 0 ${PAGE.width} ${PAGE.height}" stroke-linejoin="round" stroke-linecap="round">`,
    `<path d="M0 0H${PAGE.width}V${PAGE.height}H0Z" fill="white"/>`,
    ...shapes,
    `<text x="${PAGE_TITLE.x}" y="${PAGE_TITLE.y}" font-family="Helvetica, Arial, sans-serif" ` +
      `font-size="${PAGE_TITLE.size}" text-anchor="middle" fill="black">${def.name}</text>`,
    '</svg>',
  ].join('\n');
}

function markerShapes(id: number, corner: number): PageShape[] {
  const dictionary = new aruco.AR.Dictionary(MARKER_DICTIONARY);
  const code = dictionary.codeList[id];
  if (!code) throw new RangeError(`No marker ${id} in ${MARKER_DICTIONARY}`);
  const origin = MARKER_ORIGINS[corner]!;
  const cells = dictionary.markSize;
  const cell = MARKER_SIZE / cells;
  const rect = (x: number, y: number, w: number, h: number) =>
    `M${num(origin.x + x)} ${num(origin.y + y)}H${num(origin.x + x + w)}V${num(origin.y + y + h)}H${num(origin.x + x)}Z`;
  // Neighbouring white cells are joined per row, which avoids hairlines between them.
  let white = '';
  const bits = cells - 2;
  for (let row = 0; row < bits; row++) {
    for (let col = 0; col < bits; col++) {
      if (code[row * bits + col] !== '1') continue;
      const from = col;
      while (col + 1 < bits && code[row * bits + col + 1] === '1') col++;
      white += rect((from + 1) * cell, (row + 1) * cell, (col + 1 - from) * cell, cell);
    }
  }
  return [
    { d: rect(0, 0, MARKER_SIZE, MARKER_SIZE), fill: 'black' },
    { d: white, fill: 'white' },
  ];
}

function drawingShapes(def: VehicleDef): PageShape[] {
  return lineArt(def).map((shape) => ({
    ...shape,
    d: translatePath(shape.d, DRAWING.x, DRAWING.y),
  }));
}

/** The drawing itself, in drawing order and in the coordinates of the vehicle's definition. */
export function lineArt(def: VehicleDef): PageShape[] {
  const outline = bodyOutline(def, 0.5);
  const props = (page: 'behind' | 'front') =>
    (def.props ?? [])
      .filter((prop) => (prop.page ?? 'behind') === page)
      .map((prop): PageShape => ({ d: prop.path, fill: 'white', stroke: OUTLINE }));
  const shapes: PageShape[] = [
    ...props('behind'),
    {
      d: `M${outline.map((p) => `${num(p.x)} ${num(p.y)}`).join('L')}Z`,
      fill: 'white',
      stroke: OUTLINE,
    },
    ...def.windows.map((d): PageShape => ({ d, stroke: OUTLINE })),
    ...props('front'),
    ...def.details.map((d): PageShape => ({ d, stroke: OUTLINE })),
    ...(def.accents ?? []).map(({ path }): PageShape => ({
      d: path,
      fill: 'white',
      stroke: OUTLINE,
    })),
  ];
  for (const { x, y, radius } of def.wheels) {
    const hub = radius * HUB_RATIO;
    shapes.push(
      { d: circle(x, y, radius), fill: 'white', stroke: OUTLINE },
      { d: circle(x, y, hub), stroke: OUTLINE },
      { d: circle(x, y, hub * 0.28), stroke: FINE },
    );
    if (def.rail) {
      for (const t of SPOKES) {
        const [dx, dy] = [Math.cos(t) * hub, Math.sin(t) * hub];
        shapes.push({
          d: `M${num(x + dx * 0.28)} ${num(y + dy * 0.28)}L${num(x + dx)} ${num(y + dy)}`,
          stroke: FINE,
        });
      }
      continue;
    }
    // Wheel nuts, so that even an uncolored wheel visibly turns.
    for (let i = 0; i < 5; i++) {
      const t = ((i * 72 - 90) * Math.PI) / 180;
      shapes.push({
        d: circle(x + hub * 0.64 * Math.cos(t), y + hub * 0.64 * Math.sin(t), hub * 0.1),
        fill: 'black',
      });
    }
  }
  return shapes;
}

function circle(x: number, y: number, r: number): string {
  return `M${num(x - r)} ${num(y)}A${num(r)} ${num(r)} 0 1 0 ${num(x + r)} ${num(y)}A${num(r)} ${num(r)} 0 1 0 ${num(x - r)} ${num(y)}Z`;
}

/** Shifts path data. Relative commands stay as they are, except a leading `m`, which is absolute. */
export function translatePath(d: string, dx: number, dy: number): string {
  let first = true;
  return d.replace(/([a-df-z])([^a-df-z]*)/gi, (_, command: string, rest: string) => {
    const args = (rest.match(/[-+]?(?:\d*\.\d+|\d+)(?:e[-+]?\d+)?/gi) ?? []).map(Number);
    const shift = (i: number, by: number) => {
      args[i] = args[i]! + by;
    };
    if (command === 'm' && first) {
      shift(0, dx);
      shift(1, dy);
    } else if (command === 'H') args.forEach((_a, i) => shift(i, dx));
    else if (command === 'V') args.forEach((_a, i) => shift(i, dy));
    else if (command === 'A') {
      for (let i = 0; i < args.length; i += 7) {
        shift(i + 5, dx);
        shift(i + 6, dy);
      }
    } else if ('MLCSQT'.includes(command)) args.forEach((_a, i) => shift(i, i % 2 ? dy : dx));
    first = false;
    return command + args.map(num).join(' ');
  });
}

function num(n: number): string {
  return String(Math.round(n * 1000) / 1000);
}
