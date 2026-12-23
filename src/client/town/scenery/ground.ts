import { BUILDINGS, LAYOUT } from '../layout.ts';
import type { FlatPoint } from '../layoutTypes.ts';
import { trace } from '../path.ts';
import { footpaths, isRiver, NODES, PLAN, ROUNDABOUT } from '../plan.ts';
import { ALL_NODES, ALL_STREETS } from '../race.ts';

/** What is on the ground where, as a coarse map of the city. */
export type Surface = 'grass' | 'sidewalk' | 'road';

const CELL = 0.2;
const MIN = { x: -46, z: -90 };
const SIZE = { x: 680, z: 800 };
type Mark = (x: number, z: number, radius: number, value: number) => void;
const drawMap = (draw: (mark: Mark) => void): Uint8Array => {
  const cells = new Uint8Array(SIZE.x * SIZE.z);
  draw((x, z, radius, value) => {
    const reach = Math.ceil(radius / CELL);
    const cx = Math.round((x - MIN.x) / CELL);
    const cz = Math.round((z - MIN.z) / CELL);
    for (let i = Math.max(0, cx - reach); i <= Math.min(SIZE.x - 1, cx + reach); i++)
      for (let j = Math.max(0, cz - reach); j <= Math.min(SIZE.z - 1, cz + reach); j++) {
        if (Math.hypot(i * CELL + MIN.x - x, j * CELL + MIN.z - z) > radius) continue;
        const at = j * SIZE.x + i;
        if (cells[at]! < value) cells[at] = value;
      }
  });
  return cells;
};
const look = (map: Uint8Array, x: number, z: number): number => {
  const i = Math.round((x - MIN.x) / CELL);
  const j = Math.round((z - MIN.z) / CELL);
  return i < 0 || j < 0 || i >= SIZE.x || j >= SIZE.z ? 0 : map[j * SIZE.x + i]!;
};

const map = drawMap((mark) => {
  const along = (p: FlatPoint) => {
    mark(p.x, p.z, PLAN.roadHalfWidth + PLAN.sidewalk, 1);
    mark(p.x, p.z, PLAN.roadHalfWidth, 2);
  };
  for (const s of ALL_STREETS) {
    const line = trace(s.start, s.heading, s.pieces);
    for (let i = 0; i < line.length; i += 2) along(line[i]!);
    for (const [node, end] of [
      [ALL_NODES[s.from]!, line[0]!],
      [ALL_NODES[s.to]!, line[line.length - 1]!],
    ] as const) {
      if (node.kind === 'roundabout') {
        mark(node.x, node.z, ROUNDABOUT.kerb + PLAN.sidewalk, 1);
        mark(node.x, node.z, ROUNDABOUT.kerb, 2);
      } else
        for (let t = 0; t <= 1; t += 0.04)
          along({ x: node.x + (end.x - node.x) * t, z: node.z + (end.z - node.z) * t });
    }
  }
  for (const path of footpaths)
    path.forEach((a, i) => {
      const b = path[(i + 1) % path.length]!;
      const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / CELL);
      for (let k = 0; k < n; k++)
        mark(a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n, PLAN.sidewalk / 2, 1);
    });
});

/** Tracks on the ground (2), and the strip under the viaduct (1). */
const RAIL_HALF_WIDTH = 0.8;
const tracks = drawMap((mark) => {
  const { railway, rails, railYard, race } = LAYOUT;
  const hidden = new Set(
    Object.values(rails).flatMap(({ points, tunnels }) =>
      tunnels.flatMap(([a, b]) => points.slice(a, b + 1)),
    ),
  );
  for (const line of [
    railway,
    rails.sTrain.points,
    rails.metro.points,
    rails.lightRail.points,
    ...railYard.sidings.map((s) => s.points),
    race?.line.points ?? [],
  ])
    for (const p of line) if (!hidden.has(p)) mark(p.x, p.z, RAIL_HALF_WIDTH, p.y > 1.8 ? 1 : 2);
});
export const isTrack = (x: number, z: number): boolean => look(tracks, x, z) > 0;

export function surfaceAt(x: number, z: number): Surface {
  const island = NODES.some(
    (n) => n.kind === 'roundabout' && Math.hypot(n.x - x, n.z - z) < ROUNDABOUT.island,
  );
  if (island) return 'grass';
  return (['grass', 'sidewalk', 'road'] as const)[look(map, x, z)]!;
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

const SITES = Object.values(LAYOUT.sites);

/** Nothing of the layout is within `margin`: no street, building, site, railway or river. */
export function isFree(x: number, z: number, margin: number): boolean {
  for (let a = 0; a < 8; a++) {
    const u = x + Math.cos((a * Math.PI) / 4) * margin;
    const v = z + Math.sin((a * Math.PI) / 4) * margin;
    if (surfaceAt(u, v) !== 'grass' || isTrack(u, v)) return false;
  }
  return (
    !isRiver(x, z, margin) &&
    !SITES.some((s) => covers(s, x, z, margin)) &&
    !BUILDINGS.some((s) => covers(s, x, z, margin + 0.15))
  );
}

/** Whether something this tall would stand between the camera and a car or a train. */
export function hidesStreet(x: number, z: number, height: number): boolean {
  // The lower part of a car may be covered; the camera looks down at about 40 degrees.
  const reach = (height - 0.5) * 1.2;
  for (const azimuth of [0.65, 0.79, 0.92])
    for (let d = 0.3; d <= reach; d += 0.3) {
      const u = x - Math.cos(azimuth) * d;
      const v = z - Math.sin(azimuth) * d;
      if (surfaceAt(u, v) === 'road' || look(tracks, u, v) === 2) return true;
    }
  return false;
}
