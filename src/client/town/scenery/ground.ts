import { BUILDINGS, LAYOUT } from '../layout.ts';
import type { FlatPoint } from '../layoutTypes.ts';
import { trace } from '../path.ts';
import { isRiver, NODES, PLAN, ROUNDABOUT, streets } from '../plan.ts';

/** What is on the ground where, as a coarse map of the city. */
export type Surface = 'grass' | 'sidewalk' | 'road';

const CELL = 0.2;
const MIN = { x: -36, z: -22 };
const SIZE = { x: 340, z: 220 };
const map = (() => {
  const cells = new Uint8Array(SIZE.x * SIZE.z);
  const mark = (x: number, z: number, radius: number, value: number) => {
    const reach = Math.ceil(radius / CELL);
    const cx = Math.round((x - MIN.x) / CELL);
    const cz = Math.round((z - MIN.z) / CELL);
    for (let i = Math.max(0, cx - reach); i <= Math.min(SIZE.x - 1, cx + reach); i++)
      for (let j = Math.max(0, cz - reach); j <= Math.min(SIZE.z - 1, cz + reach); j++) {
        if (Math.hypot(i * CELL + MIN.x - x, j * CELL + MIN.z - z) > radius) continue;
        const at = j * SIZE.x + i;
        if (cells[at]! < value) cells[at] = value;
      }
  };
  const along = (p: FlatPoint) => {
    mark(p.x, p.z, PLAN.roadHalfWidth + PLAN.sidewalk, 1);
    mark(p.x, p.z, PLAN.roadHalfWidth, 2);
  };
  for (const s of streets) {
    const line = trace(s.start, s.heading, s.pieces);
    for (let i = 0; i < line.length; i += 2) along(line[i]!);
    for (const [node, end] of [
      [NODES[s.from]!, line[0]!],
      [NODES[s.to]!, line[line.length - 1]!],
    ] as const) {
      if (node.kind === 'roundabout') {
        mark(node.x, node.z, ROUNDABOUT.kerb + PLAN.sidewalk, 1);
        mark(node.x, node.z, ROUNDABOUT.kerb, 2);
      } else
        for (let t = 0; t <= 1; t += 0.1)
          along({ x: node.x + (end.x - node.x) * t, z: node.z + (end.z - node.z) * t });
    }
  }
  return cells;
})();

export function surfaceAt(x: number, z: number): Surface {
  const i = Math.round((x - MIN.x) / CELL);
  const j = Math.round((z - MIN.z) / CELL);
  if (i < 0 || j < 0 || i >= SIZE.x || j >= SIZE.z) return 'grass';
  const island = NODES.some(
    (n) => n.kind === 'roundabout' && Math.hypot(n.x - x, n.z - z) < ROUNDABOUT.island,
  );
  if (island) return 'grass';
  return (['grass', 'sidewalk', 'road'] as const)[map[j * SIZE.x + i]!]!;
}

/** Whether a rectangle grown by `margin` contains a point. */
export function covers(
  r: { x: number; z: number; width: number; depth: number; turn: number },
  x: number,
  z: number,
  margin = 0,
): boolean {
  const dx = x - r.x;
  const dz = z - r.z;
  const along = Math.abs(dx * Math.cos(r.turn) - dz * Math.sin(r.turn));
  const across = Math.abs(dx * Math.sin(r.turn) + dz * Math.cos(r.turn));
  return along < r.width / 2 + margin && across < r.depth / 2 + margin;
}

const RAILWAY_HALF_WIDTH = 0.8;
const SITES = Object.values(LAYOUT.sites);

/** Nothing of the layout is within `margin`: no street, building, site, railway or river. */
export function isFree(x: number, z: number, margin: number): boolean {
  for (let a = 0; a < 8; a++) {
    const u = x + Math.cos((a * Math.PI) / 4) * margin;
    const v = z + Math.sin((a * Math.PI) / 4) * margin;
    if (surfaceAt(u, v) !== 'grass') return false;
  }
  return (
    !isRiver(x, z, margin) &&
    !SITES.some((s) => covers(s, x, z, margin)) &&
    !BUILDINGS.some((s) => covers(s, x, z, margin + 0.15)) &&
    !LAYOUT.railway.some((p) => Math.hypot(p.x - x, p.z - z) < RAILWAY_HALF_WIDTH + margin)
  );
}

/** Whether something this tall would stand between the camera and a car on the street. */
export function hidesStreet(x: number, z: number, height: number): boolean {
  // The lower part of a car may be covered; the camera looks down at about 40 degrees.
  const reach = (height - 0.5) * 1.2;
  for (const azimuth of [0.65, 0.79, 0.92])
    for (let d = 0.3; d <= reach; d += 0.3)
      if (surfaceAt(x - Math.cos(azimuth) * d, z - Math.sin(azimuth) * d) === 'road') return true;
  return false;
}
