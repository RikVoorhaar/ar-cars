import type { Network } from '../network.ts';
import type { PathPoint, Vec } from '../path.ts';
import {
  blocks,
  HEIGHT,
  insidePolygon,
  isRiver,
  junctionOutline,
  NODES,
  outside,
  PLAN,
  RIVER,
  riverX,
  ROUNDABOUT,
  shifted,
  simplify,
} from '../plan.ts';
import type { Random } from '../random.ts';
import type { Builder } from './builder.ts';
import { COLORS, FLOWERS, GRASS, nth } from './colors.ts';

const HALF_WALK = PLAN.sidewalk / 2;

/** The river's rows: close together near the town, far apart in the distance. */
const ROWS = (() => {
  const rows: number[] = [];
  for (let z = -130; z <= 130; z += Math.abs(z + 0.1) < 40 ? 0.8 : 5) rows.push(z);
  return rows;
})();
const riverLine = (offset: number): Vec[] => ROWS.map((z) => ({ x: riverX(z) + offset, z }));

export function addGround(b: Builder, random: Random): void {
  const { country } = HEIGHT;
  // The patches below stay under everything that stands on the ground.
  const base = country - 0.04;
  const west = riverLine(-RIVER.bank);
  const east = riverLine(RIVER.bank);
  b.ribbon(
    west.map((p) => ({ x: -130, z: p.z })),
    base,
    west,
    base,
    GRASS,
  );
  b.ribbon(
    east,
    base,
    east.map((p) => ({ x: 130, z: p.z })),
    base,
    GRASS,
  );
  // Lighter and darker patches in the countryside.
  let layer = 0;
  for (let i = 0; i < 90; i++) {
    const x = (random() - 0.5) * 130;
    const z = (random() - 0.5) * 110;
    const r = 2 + random() * 5;
    const turn = random() * 3;
    const color = random() < 0.5 ? COLORS.grassLight : COLORS.grassDark;
    const outline = Array.from({ length: 26 }, (_, k) => {
      const a = (k / 26) * Math.PI * 2;
      const u = Math.cos(a) * r * 1.5;
      const v = Math.sin(a) * r * 0.8;
      return {
        x: x + u * Math.cos(turn) + v * Math.sin(turn),
        z: z - u * Math.sin(turn) + v * Math.cos(turn),
      };
    });
    if (outline.some((p) => isRiver(p.x, p.z, 0.3)) || isRiver(x, z, 2)) continue;
    b.polygon(outline, color, base + 0.003 + layer++ * 0.0004);
  }

  // Banks and water.
  const wetWest = riverLine(-RIVER.water);
  const wetEast = riverLine(RIVER.water);
  b.ribbon(west, country, wetWest, RIVER.level, COLORS.sand);
  b.ribbon(wetEast, RIVER.level, east, country, COLORS.sand);
  b.ribbon(wetWest, RIVER.level, wetEast, RIVER.level, COLORS.water);
  for (const side of [-1, 1])
    b.ribbon(
      riverLine(side * RIVER.water),
      RIVER.level + 0.012,
      riverLine(side * (RIVER.water - 0.3)),
      RIVER.level + 0.012,
      COLORS.foam,
    );
  for (let i = 0; i < 60; i++) {
    const z = -34 + i * 1.15 + random();
    const x = riverX(z) + (random() - 0.5) * 2.2;
    b.box(0.07, 0.01, 0.4 + random() * 0.5, COLORS.foam, x, RIVER.level + 0.006, z);
  }
}

/** The part of a block on one side of the river. */
function besideRiver(outline: readonly Vec[], side: -1 | 1): Vec[] {
  // Seen from the edge of the bank, the river is a straight line to cut along.
  const edge = (z: number) => riverX(z) + side * RIVER.bank;
  const from = (p: Vec) => (p.x - edge(p.z)) * side;
  const out: Vec[] = [];
  const dense: Vec[] = [];
  outline.forEach((a, i) => {
    const c = outline[(i + 1) % outline.length]!;
    const n = Math.ceil(Math.hypot(c.x - a.x, c.z - a.z) / 0.5);
    for (let k = 0; k < n; k++)
      dense.push({ x: a.x + ((c.x - a.x) * k) / n, z: a.z + ((c.z - a.z) * k) / n });
  });
  const follow = (z0: number, z1: number) => {
    const n = Math.ceil(Math.abs(z1 - z0) / 0.6);
    for (let k = 0; k <= n; k++) {
      const z = z0 + ((z1 - z0) * k) / n;
      out.push({ x: edge(z), z });
    }
  };
  let left: number | null = null;
  // Start on dry land, so that every stretch along the water has a beginning and an end.
  const first = dense.findIndex((p, i) => from(p) > 0 && from(dense.at(i - 1)!) <= 0);
  for (let i = 0; i <= dense.length; i++) {
    const p = dense[(first + i) % dense.length]!;
    const before = dense.at((first + i - 1) % dense.length)!;
    const dry = from(p) > 0;
    const wasDry = from(before) > 0;
    if (dry !== wasDry) {
      const t = from(before) / (from(before) - from(p));
      const z = before.z + (p.z - before.z) * t;
      if (dry) {
        if (left !== null) follow(left, z);
        left = null;
      } else left = z;
    }
    if (dry && i < dense.length) out.push(p);
  }
  return out;
}

export function addStreets(b: Builder, network: Network): void {
  // Asphalt.
  const half = PLAN.roadHalfWidth + 0.02;
  for (const centre of network.centrelines) {
    const line = simplify(centre);
    // A little overlap with the junctions hides the seams.
    const [first, last] = [line[0]!, line[line.length - 1]!];
    line.unshift({ ...first, x: first.x - first.tx * 0.06, z: first.z - first.tz * 0.06 });
    line.push({ ...last, x: last.x + last.tx * 0.06, z: last.z + last.tz * 0.06 });
    b.ribbon(shifted(line, -half), 0, shifted(line, half), 0, COLORS.road);
  }
  NODES.forEach((node, i) => {
    if (node.kind !== 'tunnel') b.polygon(simplify(junctionOutline(i)), COLORS.road, 0);
  });

  // Sidewalks with their kerbs, and the grass inside.
  const walk = (middle: readonly PathPoint[], closed: boolean) => {
    const kerb = shifted(middle, -HALF_WALK);
    const inner = shifted(middle, HALF_WALK);
    b.ribbon(kerb, HEIGHT.sidewalk, inner, HEIGHT.sidewalk, COLORS.sidewalk, closed);
    b.ribbon(kerb, -0.02, kerb, HEIGHT.sidewalk, COLORS.sidewalk, closed);
    return inner;
  };
  const edge = walk(
    outside.filter((p) => p.x > PLAN.tunnelX || p.z > 9),
    false,
  );
  b.ribbon(edge, HEIGHT.sidewalk, edge, HEIGHT.country, COLORS.sidewalk);
  for (const block of blocks) {
    const inner = walk(block, true);
    const xs = inner.map((p) => p.x);
    const middle = riverX(inner[0]!.z);
    const wet = Math.min(...xs) < middle && middle < Math.max(...xs);
    const parts = wet ? [besideRiver(inner, -1), besideRiver(inner, 1)] : [inner];
    for (const part of parts) b.polygon(part, COLORS.grassLight, HEIGHT.block, 0.17);
  }

  const paint = (p: Vec, tx: number, tz: number, along: number, across: number, y = 0.012) =>
    b.box(along, 0.004, across, COLORS.marking, p.x, y - 0.004, p.z, Math.atan2(-tz, tx));
  for (const line of network.centrelines) {
    // Dashes of 0.6 every 1.2, centred on the stretch.
    const n = Math.max(1, Math.floor((line.length - 1) / 12));
    const first = (line.length - 1 - (n - 1) * 12) / 2;
    for (let i = 0; i < n; i++) {
      const p = line[Math.round(first + i * 12)]!;
      paint(p, p.tx, p.tz, 0.6, 0.1);
    }
  }
  for (const lane of network.lanes) {
    if (lane.kind === 'turn') continue;
    const end = lane.path.end;
    const node = NODES.find((n) => Math.hypot(n.x - end.x, n.z - end.z) < 5)!;
    const crossing = node.kind === 'cross' && lane.kind === 'road';
    if (!crossing) {
      paint({ x: end.x - end.tx * 0.1, z: end.z - end.tz * 0.1 }, end.tx, end.tz, 0.16, 1.2);
      continue;
    }
    // A zebra crossing across the whole street, just past the stop lines.
    const middle = {
      x: node.x - end.tx * (PLAN.junction - 0.3),
      z: node.z - end.tz * (PLAN.junction - 0.3),
    };
    for (let i = -2; i <= 2; i++)
      paint(
        { x: middle.x - end.tz * i * 0.56, z: middle.z + end.tx * i * 0.56 },
        end.tx,
        end.tz,
        0.72,
        0.3,
      );
  }

  for (const node of NODES) if (node.kind === 'roundabout') addIsland(b, node);
}

/** A round flower bed with a giant duck, whom everybody has to drive around. */
function addIsland(b: Builder, at: Vec): void {
  b.place(at.x, 0, at.z);
  b.cone(ROUNDABOUT.island, ROUNDABOUT.island, 0.1, COLORS.sidewalk, 0, 0, 0, 28);
  b.cone(1.42, 1.25, 0.12, COLORS.grassLight, 0, 0.08, 0, 24);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    b.gem(0.12, nth(FLOWERS, i), Math.cos(a) * 1.12, 0.2, Math.sin(a) * 1.12);
  }
  b.cone(0.75, 0.62, 0.22, COLORS.water, 0, 0.18, 0, 16);
  addDuck(b, 0, 0.36, 0, 2.2, -0.5);
}

function addDuck(b: Builder, x: number, y: number, z: number, size: number, turn: number): void {
  const at = (along: number) =>
    [x + Math.cos(turn) * along * size, z - Math.sin(turn) * along * size] as const;
  const ball = (r: number, up: number, along: number, squash: [number, number, number]) => {
    const [px, pz] = at(along);
    b.ball(r * size, 0xffe14d, px, y + up * size, pz, 1, squash, turn);
  };
  ball(0.24, 0.13, 0, [1.35, 0.85, 0.95]);
  ball(0.08, 0.2, -0.3, [1.4, 0.9, 0.9]);
  ball(0.16, 0.42, 0.2, [1, 1, 1]);
  const [bx, bz] = at(0.38);
  b.ball(0.08 * size, 0xff8c1a, bx, y + 0.39 * size, bz, 0, [1.3, 0.5, 1.1], turn);
  for (const side of [-1, 1]) {
    const [ex, ez] = at(0.3);
    b.ball(
      0.025 * size,
      COLORS.dark,
      ex + Math.sin(turn) * side * 0.09 * size,
      y + 0.47 * size,
      ez + Math.cos(turn) * side * 0.09 * size,
      0,
    );
  }
}

export const insideBlock = (x: number, z: number): boolean =>
  blocks.some((block) => insidePolygon(block, x, z));
