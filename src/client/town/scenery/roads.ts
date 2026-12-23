import type { Network } from '../network.ts';
import type { PathPoint, Vec } from '../path.ts';
import { LAYOUT } from '../layout.ts';
import {
  footpaths,
  HARBOR,
  HEIGHT,
  insidePolygon,
  isRiver,
  junctionOutline,
  NODES,
  lowBlocks,
  QUAY_Z,
  outside,
  PLAN,
  raisedBlocks,
  RIVER,
  riverX,
  coastX,
  SEA,
  type PlanNode,
  ROUNDABOUT,
  SINGLE_TRACK,
  shifted,
  simplify,
} from '../plan.ts';
import { BRIDGE } from '../race.ts';
import type { Random } from '../random.ts';
import type { Builder } from './builder.ts';
import { COLORS, FLOWERS, GRASS, nth } from './colors.ts';

const HALF_WALK = PLAN.sidewalk / 2;

/** The river's rows: close together near the town, far apart in the distance. */
const ROWS = (() => {
  const rows: number[] = [];
  for (let z = -130; z <= 130; z += z > -62 && z < 42 ? 0.8 : 2.5) rows.push(z);
  return rows;
})();
/** The east side, in two parts with the harbor basin in between. */
const EAST_ROWS = [
  [...ROWS.filter((z) => z < HARBOR.minZ - 0.1), HARBOR.minZ],
  [HARBOR.maxZ, ...ROWS.filter((z) => z > HARBOR.maxZ + 0.1)],
] as const;
const riverLine = (offset: number, rows: readonly number[] = ROWS): Vec[] =>
  rows.map((z) => ({ x: riverX(z) + offset, z }));

export function addGround(b: Builder, random: Random): void {
  const { country } = HEIGHT;
  // The patches below stay under everything that stands on the ground.
  const base = country - 0.04;
  const west = riverLine(-RIVER.bank);
  const { maxX, minZ, maxZ } = HARBOR;
  const north = riverLine(RIVER.bank, EAST_ROWS[0]);
  const south = riverLine(RIVER.bank, EAST_ROWS[1]);
  const east = [...north, { x: maxX, z: minZ }, { x: maxX, z: maxZ }, ...south];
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
    east.map((p) => ({ x: SEA.quay, z: p.z })),
    base,
    GRASS,
  );
  addSea(b, base, random);
  // Lighter and darker patches in the countryside.
  let layer = 0;
  for (let i = 0; i < 130; i++) {
    const x = 7 + (random() - 0.5) * 160;
    const z = -10 + (random() - 0.5) * 130;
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
    b.polygon(outline, color, base + 0.003 + layer++ * 0.0002);
  }

  // Paved places.
  const paved = (x0: number, x1: number, z0: number, z1: number, color: number, up = 0) =>
    b.polygon(
      [
        { x: x0, z: z0 },
        { x: x1, z: z0 },
        { x: x1, z: z1 },
        { x: x0, z: z1 },
      ],
      color,
      country + 0.006 + up,
    );
  const { zoo } = LAYOUT.sites;
  paved(27.5, 64.6, -42.9, -31.4, 0xd8c9b0);
  paved(59.9, SEA.quay, SEA.north + 0.1, SEA.south - 0.1, COLORS.paving);
  paved(zoo.x - zoo.width / 2, zoo.x + zoo.width / 2, zoo.z + zoo.depth / 2, -23.1, COLORS.paving);
  paved(36.1, 48.1, -21.7, -17.4, COLORS.paving);
  paved(37, 46, -4.4, 2.9, COLORS.paving);
  paved(11, maxX + 1.2, maxZ, -23, COLORS.paving);
  paved(maxX, maxX + 1.4, minZ, maxZ, COLORS.paving, 0.001);

  // Banks and water.
  const wetWest = riverLine(-RIVER.water);
  b.ribbon(west, country, wetWest, RIVER.level, COLORS.sand);
  const foam = (rows: readonly number[], side: -1 | 1) =>
    b.ribbon(
      riverLine(side * RIVER.water, rows),
      RIVER.level + 0.012,
      riverLine(side * (RIVER.water - 0.3), rows),
      RIVER.level + 0.012,
      COLORS.foam,
    );
  foam(ROWS, -1);
  for (const rows of EAST_ROWS) {
    b.ribbon(
      riverLine(RIVER.water, rows),
      RIVER.level,
      riverLine(RIVER.bank, rows),
      country,
      COLORS.sand,
    );
    foam(rows, 1);
  }
  const wet = [minZ, ...ROWS.filter((z) => z > minZ && z < maxZ), maxZ];
  b.ribbon(
    [
      ...riverLine(RIVER.water, EAST_ROWS[0]),
      ...wet.map((z) => ({ x: maxX, z })),
      ...riverLine(RIVER.water, EAST_ROWS[1]),
    ],
    RIVER.level,
    [EAST_ROWS[0], wet, EAST_ROWS[1]].flatMap((rows) => riverLine(-RIVER.water, rows)),
    RIVER.level,
    COLORS.water,
  );
  // The quay walls around the basin.
  const wall = [north.at(-1)!, { x: maxX, z: minZ }, { x: maxX, z: maxZ }, south[0]!];
  b.ribbon(wall, country, wall, RIVER.level, 0xcdb898);
  for (let i = 0; i < 95; i++) {
    const basin = i > 78;
    const z = basin ? minZ + 1 + random() * (maxZ - minZ - 2) : -58 + i * 1.18 + random();
    const x = basin ? 11 + random() * 14 : riverX(z) + (random() - 0.5) * 2.2;
    b.box(0.07, 0.01, 0.4 + random() * 0.5, COLORS.foam, x, RIVER.level + 0.006, z);
  }
}

/** Beaches, the walls of the port, and water as far as one can see. */
function addSea(b: Builder, base: number, random: Random): void {
  const { country } = HEIGHT;
  const { quay, north, south, level } = SEA;
  const line = (rows: readonly number[], out: number) =>
    rows.map((z) => ({ x: coastX(z) + out, z }));
  for (const rows of [
    [...ROWS.filter((z) => z < north - 0.1), north - 1e-3],
    [south + 1e-3, ...ROWS.filter((z) => z > south + 0.1)],
  ]) {
    b.ribbon(
      rows.map((z) => ({ x: quay, z })),
      base,
      line(rows, 0),
      base,
      GRASS,
    );
    b.ribbon(line(rows, -1.6), country + 0.004, line(rows, 0), country + 0.004, COLORS.sand);
    b.ribbon(line(rows, 0), country + 0.004, line(rows, 2), level, COLORS.sand);
    b.ribbon(line(rows, 1.9), level + 0.012, line(rows, 2.35), level + 0.012, COLORS.foam);
  }
  const wall = [
    { x: coastX(north - 1e-3) + 2, z: north },
    { x: quay, z: north },
    { x: quay, z: south },
    { x: coastX(south) + 2.2, z: south },
  ];
  b.ribbon(wall, country, wall, level - 0.1, 0xcdb898);
  b.ribbon(
    [
      { x: quay - 1, z: -130 },
      { x: quay - 1, z: 150 },
    ],
    level,
    [
      { x: 220, z: -130 },
      { x: 220, z: 150 },
    ],
    level,
    COLORS.water,
  );
  for (let i = 0; i < 260; i++) {
    const z = -60 + random() * 110;
    const x = coastX(z) + 3 + random() * 38;
    b.box(0.07, 0.01, 0.5 + random() * 0.9, COLORS.foam, x, level + 0.006, z);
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
  const into = (p: Vec) => b.world(p.x, p.z);
  for (const centre of network.centrelines) {
    const line = simplify(centre);
    into(line[line.length >> 1]!);
    // A little overlap with the junctions hides the seams.
    const [first, last] = [line[0]!, line[line.length - 1]!];
    line.unshift({ ...first, x: first.x - first.tx * 0.06, z: first.z - first.tz * 0.06 });
    line.push({ ...last, x: last.x + last.tx * 0.06, z: last.z + last.tz * 0.06 });
    b.ribbon(shifted(line, -half), 0, shifted(line, half), 0, COLORS.road);
  }
  NODES.forEach((node, i) => {
    // A crossing on the arm of a junction is part of that one.
    const own = !NODES.some((n) => n.far?.over === i);
    if (node.kind !== 'tunnel' && own)
      into(node).polygon(simplify(junctionOutline(i)), COLORS.road, 0);
  });

  // Sidewalks with their kerbs, open where trains pass.
  const crossings = NODES.filter((n) => n.kind === 'rails');
  // The bridge to the racing area starts on the corner of the street along the harbor.
  const mouth = (p: Vec) =>
    p.x < BRIDGE.x + PLAN.roadHalfWidth + 0.8 && p.z < QUAY_Z + PLAN.junction && p.z > QUAY_Z - 3;
  const walk = (middle: readonly PathPoint[], closed: boolean, sunk: boolean) => {
    for (const { line, whole } of cutAt(middle, crossings, closed, mouth)) {
      into(line[line.length >> 1]!);
      const kerb = shifted(line, -HALF_WALK);
      const inner = shifted(line, HALF_WALK);
      b.ribbon(kerb, HEIGHT.sidewalk, inner, HEIGHT.sidewalk, COLORS.sidewalk, whole);
      b.ribbon(kerb, -0.02, kerb, HEIGHT.sidewalk, COLORS.sidewalk, whole);
      if (sunk) b.ribbon(inner, HEIGHT.sidewalk, inner, HEIGHT.country, COLORS.sidewalk, whole);
    }
    return shifted(middle, HALF_WALK);
  };
  walk(
    outside.filter((p) => p.x > PLAN.tunnelX || p.z > 9),
    false,
    true,
  );
  for (const block of lowBlocks) walk(block, true, true);
  for (const block of raisedBlocks) {
    const inner = walk(block, true, false);
    const xs = inner.map((p) => p.x);
    const middle = riverX(inner[0]!.z);
    const wet = Math.min(...xs) < middle && middle < Math.max(...xs);
    const parts = wet ? [besideRiver(inner, -1), besideRiver(inner, 1)] : [inner];
    for (const part of parts) b.polygon(part, COLORS.grassLight, HEIGHT.block, 0.17);
  }
  // Footpaths; where one follows a sidewalk it lies just below it.
  for (const path of footpaths) {
    into(path[0]!);
    const y = HEIGHT.sidewalk - 0.004;
    const [left, right] = [shifted(path, -HALF_WALK), shifted(path, HALF_WALK)];
    b.ribbon(left, y, right, y, COLORS.sidewalk, true);
    for (const edge of [left, right])
      b.ribbon(edge, y, edge, HEIGHT.country, COLORS.sidewalk, true);
  }
  // Smooth panels for the rails to lie in, all the way across.
  for (const { x, z, turn, half } of [...LAYOUT.crossings, ...LAYOUT.overpasses]) {
    b.place(x, 0, z, turn);
    b.box(2 * (PLAN.roadHalfWidth + PLAN.sidewalk), 0.08, 2 * half, 0x9b9fb0, 0, -0.074, 0);
    for (const s of [-1, 1])
      b.box(2 * PLAN.roadHalfWidth, 0.004, 0.1, COLORS.yellow, 0, 0.006, s * (half - 0.09));
  }

  const paint = (p: Vec, tx: number, tz: number, along: number, across: number, y = 0.012) =>
    into(p).box(along, 0.004, across, COLORS.marking, p.x, y - 0.004, p.z, Math.atan2(-tz, tx));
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
    if (lane.kind === 'turn' || lane.race) continue;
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

/** Leaves gaps in a sidewalk where one of these places is on its street. */
function cutAt(
  middle: readonly PathPoint[],
  places: readonly PlanNode[],
  closed: boolean,
  also: (p: Vec) => boolean,
): { line: PathPoint[]; whole: boolean }[] {
  const near = PLAN.roadHalfWidth + PLAN.sidewalk;
  const isCut = (p: Vec) =>
    also(p) ||
    places.some((q) => {
      const [u, v] = [Math.abs(p.x - q.x), Math.abs(p.z - q.z)];
      const half = q.half ?? SINGLE_TRACK;
      return (u < half && v < near) || (v < half && u < near);
    });
  const dense: PathPoint[] = [];
  middle.forEach((a, i) => {
    dense.push(a);
    const c = middle[(i + 1) % middle.length]!;
    const length = Math.hypot(c.x - a.x, c.z - a.z);
    if (length < 0.4 || (!closed && i === middle.length - 1)) return;
    const [tx, tz] = [(c.x - a.x) / length, (c.z - a.z) / length];
    for (let d = 0.1; d < length; d += 0.1)
      dense.push({ x: a.x + tx * d, z: a.z + tz * d, tx, tz });
  });
  if (!dense.some(isCut)) return [{ line: [...middle], whole: closed }];
  // A closed line is cut open at its first gap.
  const first = closed ? dense.findIndex(isCut) : 0;
  const out: { line: PathPoint[]; whole: boolean }[] = [];
  let line: PathPoint[] = [];
  const finish = () => {
    if (line.length > 1) out.push({ line: simplify(line), whole: false });
    line = [];
  };
  for (let i = 0; i < dense.length; i++) {
    const p = dense[(first + i) % dense.length]!;
    if (isCut(p)) finish();
    else line.push(p);
  }
  finish();
  return out;
}

/** Whether the ground here is raised a little. */
export const insideBlock = (x: number, z: number): boolean =>
  raisedBlocks.some((block) => insidePolygon(block, x, z));
