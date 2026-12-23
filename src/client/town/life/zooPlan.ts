/**
 * The floor plan of the zoo, in plain numbers: x along the width, z out of the open front, both
 * from the middle of the site. Drawn for 24 x 17 and stretched for a larger site.
 */
import { FOOT, NORTH_ROW, pathBend, SOUTH_ROW } from '../zooBridges.ts';

export type Spot = readonly [x: number, z: number];

/** An oval that an animal's middle stays within. */
export interface Home {
  x: number;
  z: number;
  rx: number;
  rz: number;
}

export interface Pool {
  x: number;
  z: number;
  rx: number;
  rz: number;
}

export type Border = 'hedge' | 'fence' | 'rocks' | 'logs';

interface Room {
  x: number;
  z: number;
  /** Half the width and half the depth. */
  hw: number;
  hd: number;
  floor: number;
  border: Border;
  color?: number;
  pool?: Home & { ice?: boolean };
}

const GRASS = 0x93d765;
const SAVANNA = 0xf0d57f;
const SAND = 0xf7dfa0;
const JUNGLE = 0x6cc561;

/** Pools and homes are measured from the middle of their room. */
const EAST_ROOMS = {
  elephants: { x: -9.05, z: -5.75, hw: 2.65, hd: 2.15, floor: 0xe6cf8d, border: 'logs' },
  savanna: { x: -3.1, z: -5.75, hw: 3.15, hd: 2.15, floor: SAVANNA, border: 'fence' },
  bear: { x: 2.05, z: -5.75, hw: 1.85, hd: 2.15, floor: GRASS, border: 'rocks' },
  monkeys: { x: 6.0, z: -5.75, hw: 1.95, hd: 2.15, floor: JUNGLE, border: 'hedge' },
  gorilla: { x: 9.85, z: -5.75, hw: 1.8, hd: 2.15, floor: JUNGLE, border: 'rocks' },
  lions: { x: -8.4, z: 0, hw: 2.0, hd: 2.05, floor: SAVANNA, border: 'rocks' },
  crocodile: {
    x: -4.75,
    z: 0,
    hw: 1.6,
    hd: 2.05,
    floor: SAND,
    border: 'hedge',
    pool: { x: 0, z: 0.75, rx: 1.3, rz: 0.95 },
  },
  rhino: { x: -1.3, z: 0, hw: 1.8, hd: 2.05, floor: 0xe6cf8d, border: 'logs' },
  hippos: {
    x: 2.6,
    z: 0,
    hw: 2.05,
    hd: 2.05,
    floor: GRASS,
    border: 'hedge',
    pool: { x: 0, z: 0.1, rx: 1.8, rz: 1.65 },
  },
  tiger: { x: 6.3, z: 0, hw: 1.6, hd: 2.05, floor: JUNGLE, border: 'rocks' },
  polar: {
    x: 9.45,
    z: 0,
    hw: 1.5,
    hd: 2.05,
    floor: 0xf4fbff,
    border: 'rocks',
    color: 0xe3f3fb,
    pool: { x: 0, z: 1.1, rx: 1.2, rz: 0.7, ice: true },
  },
  desert: { x: -9.5, z: 5.3, hw: 2.25, hd: 1.85, floor: SAND, border: 'fence' },
  kangaroo: { x: -5.6, z: 5.3, hw: 1.6, hd: 1.85, floor: 0xf2c98a, border: 'fence' },
  panda: { x: -2.85, z: 5.3, hw: 1.1, hd: 1.85, floor: GRASS, border: 'hedge' },
  penguins: {
    x: 3.45,
    z: 5.3,
    hw: 1.65,
    hd: 1.85,
    floor: 0xf4fbff,
    border: 'rocks',
    color: 0xe3f3fb,
    pool: { x: 0.05, z: 0.75, rx: 1.4, rz: 0.88, ice: true },
  },
  seaLion: {
    x: 6.6,
    z: 5.3,
    hw: 1.4,
    hd: 1.85,
    floor: 0xd9e2ea,
    border: 'rocks',
    pool: { x: 0, z: 0, rx: 1.2, rz: 1.55 },
  },
  jungle: { x: 9.95, z: 5.3, hw: 1.85, hd: 1.85, floor: JUNGLE, border: 'hedge' },
} as const satisfies Record<string, Room>;

/** Across the railways: cold and high places, a forest, and water to bathe in. */
const WEST_ROOMS = {
  highland: { x: -9.15, z: -5.75, hw: 2.6, hd: 2.15, floor: 0xa9d873, border: 'logs' },
  muskOx: { x: -4.65, z: -5.75, hw: 1.9, hd: 2.15, floor: 0xe4eef0, border: 'rocks' },
  moose: { x: -0.8, z: -5.75, hw: 1.95, hd: 2.15, floor: GRASS, border: 'logs' },
  sloth: { x: 3.2, z: -5.75, hw: 2.05, hd: 2.15, floor: JUNGLE, border: 'hedge' },
  redPanda: { x: 6.7, z: -5.75, hw: 1.45, hd: 2.15, floor: GRASS, border: 'hedge' },
  alpacas: { x: 9.95, z: -5.75, hw: 1.8, hd: 2.15, floor: 0xd6dd84, border: 'fence' },
  capybaras: {
    x: -8.3,
    z: 0,
    hw: 2.3,
    hd: 2.05,
    floor: GRASS,
    border: 'rocks',
    pool: { x: 0.75, z: 0.3, rx: 1.25, rz: 1.35 },
  },
  anteater: { x: -4.2, z: 0, hw: 1.8, hd: 2.05, floor: 0xe6cf8d, border: 'fence' },
  bigEars: { x: -0.9, z: 0, hw: 1.5, hd: 2.05, floor: 0xffdf9e, border: 'hedge' },
  otter: {
    x: 2.3,
    z: 0,
    hw: 1.7,
    hd: 2.05,
    floor: GRASS,
    border: 'rocks',
    pool: { x: 0, z: 0.2, rx: 1.35, rz: 1.45 },
  },
  boars: { x: 5.9, z: 0, hw: 1.9, hd: 2.05, floor: 0xc9a675, border: 'logs' },
  walrus: {
    x: 9.75,
    z: 0,
    hw: 1.95,
    hd: 2.05,
    floor: 0xf4fbff,
    border: 'rocks',
    color: 0xe3f3fb,
    pool: { x: 0, z: 1.15, rx: 1.5, rz: 0.65, ice: true },
  },
  lemurs: { x: -10.05, z: 5.3, hw: 1.7, hd: 1.85, floor: JUNGLE, border: 'hedge' },
  porcupine: { x: -7.05, z: 5.3, hw: 1.3, hd: 1.85, floor: 0xe6cf8d, border: 'logs' },
  armadillo: { x: -4.45, z: 5.3, hw: 1.3, hd: 1.85, floor: SAND, border: 'fence' },
  koala: { x: -1.9, z: 5.3, hw: 1.25, hd: 1.85, floor: 0xb9dc8a, border: 'hedge' },
  beaver: {
    x: 1.25,
    z: 5.3,
    hw: 1.9,
    hd: 1.85,
    floor: GRASS,
    border: 'logs',
    pool: { x: 0.35, z: 0.2, rx: 1.3, rz: 1.3 },
  },
  reindeer: { x: 5.05, z: 5.3, hw: 1.9, hd: 1.85, floor: 0xf4fbff, border: 'fence' },
  fennecs: { x: 8.15, z: 5.3, hw: 1.2, hd: 1.85, floor: SAND, border: 'rocks' },
  raccoon: { x: 10.55, z: 5.3, hw: 1.2, hd: 1.85, floor: GRASS, border: 'hedge' },
} as const satisfies Record<string, Room>;
export type Half = 'east' | 'west';
export type RoomId = keyof typeof EAST_ROOMS | keyof typeof WEST_ROOMS;

/** Home of each animal within its room: x, z, rx, rz, and the radius that its body takes up. */
const EAST_HOMES = {
  elephant: ['elephants', -0.9, 0.3, 0.5, 0.45, 1.1],
  calf: ['elephants', 1.7, 0.7, 0.18, 0.5, 0.6],
  giraffe: ['savanna', -2.05, 0.1, 0.22, 0.6, 0.7],
  zebra1: ['savanna', 0.2, -1.0, 0.5, 0.25, 0.6],
  zebra2: ['savanna', 0.25, 0.95, 0.5, 0.25, 0.6],
  ostrich: ['savanna', 2.2, 0.2, 0.25, 0.9, 0.5],
  bear: ['bear', 0.1, 0.35, 0.65, 0.75, 0.8],
  gorilla: ['gorilla', 0.05, 0.45, 0.65, 0.65, 0.72],
  lion: ['lions', 0.65, 0.8, 0.45, 0.3, 0.7],
  lioness: ['lions', -0.9, -0.8, 0.3, 0.3, 0.66],
  crocodile: ['crocodile', 0, 0.75, 0.32, 0.12, 0.9],
  flamingo1: ['crocodile', -0.85, -1.2, 0.1, 0.1, 0.32],
  flamingo2: ['crocodile', 0, -1.05, 0.1, 0.1, 0.32],
  flamingo3: ['crocodile', 0.85, -1.2, 0.1, 0.1, 0.32],
  rhino: ['rhino', 0.02, 0.3, 0.45, 0.55, 0.95],
  hippo: ['hippos', -0.45, 0.45, 0.25, 0.25, 0.8],
  hippo2: ['hippos', 1.0, -0.6, 0.15, 0.15, 0.42],
  tiger: ['tiger', 0.05, 0.45, 0.5, 0.6, 0.72],
  polar: ['polar', 0, -0.6, 0.45, 0.2, 0.75],
  camel: ['desert', -0.85, 0.05, 0.4, 0.6, 0.8],
  kangaroo: ['kangaroo', 0.05, 0.3, 0.65, 0.7, 0.55],
  panda: ['panda', 0, 0.35, 0.15, 0.5, 0.62],
  seaLion: ['seaLion', 0, 0, 0.02, 0.02, 0.6],
  tortoise: ['jungle', 0.75, 0.95, 0.35, 0.2, 0.42],
} as const satisfies Record<string, readonly [RoomId, number, number, number, number, number]>;
const WEST_HOMES = {
  highland: ['highland', -0.9, 0.25, 0.45, 0.6, 1.0],
  highlandCalf: ['highland', 1.55, 0.55, 0.25, 0.55, 0.6],
  muskOx: ['muskOx', 0, 0.25, 0.65, 0.65, 0.95],
  moose: ['moose', 0, 0.3, 0.7, 0.6, 0.95],
  tapir: ['sloth', -0.8, 0.95, 0.4, 0.25, 0.65],
  redPanda: ['redPanda', 0, 0.4, 0.6, 0.8, 0.5],
  alpaca1: ['alpacas', -0.8, 0.35, 0.28, 0.75, 0.5],
  alpaca2: ['alpacas', 0.8, 0.35, 0.28, 0.75, 0.5],
  capybaraBath: ['capybaras', 0.75, 0.3, 0.3, 0.35, 0.65],
  capybara: ['capybaras', -1.25, 0.6, 0.15, 0.55, 0.6],
  capybaraBaby: ['capybaras', -1.15, -1.0, 0.35, 0.1, 0.35],
  anteater: ['anteater', 0, 0.3, 0.6, 0.65, 0.85],
  bigEars: ['bigEars', 0.38, 0.35, 0.05, 0.05, 0.45],
  otter: ['otter', 0, 0.2, 0.5, 0.55, 0.5],
  boar: ['boars', -0.6, 0.2, 0.3, 0.6, 0.75],
  piglet1: ['boars', 1.15, -0.7, 0.25, 0.4, 0.32],
  piglet2: ['boars', 1.15, 0.85, 0.25, 0.4, 0.32],
  walrus: ['walrus', 0, -0.65, 0.6, 0.2, 0.85],
  lemur1: ['lemurs', -0.8, 0.4, 0.38, 0.65, 0.35],
  lemur2: ['lemurs', 0.8, 0.4, 0.38, 0.65, 0.35],
  porcupine: ['porcupine', 0, 0.3, 0.5, 0.65, 0.5],
  armadillo: ['armadillo', 0, 0.3, 0.5, 0.65, 0.45],
  beaver: ['beaver', 0.4, 0.25, 0.55, 0.5, 0.5],
  reindeer: ['reindeer', 0, 0.35, 0.85, 0.55, 0.75],
  fennec1: ['fennecs', 0, -0.5, 0.5, 0.3, 0.36],
  fennec2: ['fennecs', 0, 0.9, 0.5, 0.25, 0.36],
  raccoon: ['raccoon', 0.12, 0.6, 0.4, 0.55, 0.42],
} as const satisfies Record<
  string,
  readonly [keyof typeof WEST_ROOMS, number, number, number, number, number]
>;
export type HomeId = keyof typeof EAST_HOMES | keyof typeof WEST_HOMES;

export interface Enclosure {
  id: RoomId;
  x: number;
  z: number;
  hw: number;
  hd: number;
  floor: number;
  border: Border;
  color?: number;
  /** Counter-clockwise from above or not; the first point is not repeated. */
  outline: Spot[];
  pool?: Pool & { ice: boolean };
}

export interface ZooPlan {
  half: Half;
  /** -1 mirrors the plan, so that low things stay on the side of the camera. */
  near: 1 | -1;
  u: number;
  v: number;
  width: number;
  depth: number;
  /** Only those of its own half. */
  rooms: Record<RoomId, Enclosure>;
  homes: Record<HomeId, Home & { room: RoomId; radius: number }>;
  /**
   * Around the middle row; everybody strolls along it. It is closed, unless both of its ends are at
   * the foot of a bridge to the other half.
   */
  promenade: Spot[];
  closed: boolean;
  /** From the gate to the promenade. */
  entrance: Spot[];
  /** How far everything at this x is moved along z, which makes the paths wind. */
  bend(x: number): number;
  /** Turns a place on the drawing into one on the site. */
  place(x: number, z: number): Spot;
}

const CORNER = 0.75;
/** Between an enclosure and its neighbor or the path. */
const MARGIN = 0.12;

export function planZoo(
  width: number,
  depth: number,
  near: 1 | -1,
  half: Half = 'east',
  joined = half === 'west',
): ZooPlan {
  const [ROOMS, HOMES] = half === 'east' ? [EAST_ROOMS, EAST_HOMES] : [WEST_ROOMS, WEST_HOMES];
  const u = width / 24;
  const v = depth / 17;
  const bend = (x: number) => pathBend(x / u);
  const place = (x: number, z: number): Spot => [near * x * u, z * v + bend(x * u)];

  const rooms = {} as Record<RoomId, Enclosure>;
  for (const [key, room] of Object.entries(ROOMS) as [RoomId, Room][]) {
    const hw = room.hw - MARGIN;
    const hd = room.hd - MARGIN;
    const outline: Spot[] = [];
    // Along each side a few points, so that long sides follow the bend, and round corners.
    const add = (x: number, z: number) => outline.push(place(room.x + x, room.z + z));
    for (let side = 0; side < 4; side++) {
      const sx = side === 0 || side === 3 ? 1 : -1;
      const sz = side < 2 ? 1 : -1;
      for (let i = 0; i <= 2; i++) {
        const a = ((side + i / 2) * Math.PI) / 2;
        add(sx * (hw - CORNER) + Math.cos(a) * CORNER, sz * (hd - CORNER) + Math.sin(a) * CORNER);
      }
      if (side % 2 === 0) {
        const steps = Math.max(1, Math.round((hw - CORNER) / 0.6));
        for (let i = 1; i < steps; i++) add(sx * (hw - CORNER) * (1 - (2 * i) / steps), sz * hd);
      }
    }
    const [x, z] = place(room.x, room.z);
    rooms[key] = {
      id: key,
      x,
      z,
      hw: room.hw * u,
      hd: room.hd * v,
      floor: room.floor,
      border: room.border,
      color: room.color,
      outline,
      pool: room.pool && {
        x: x + near * room.pool.x * u,
        z: z + room.pool.z * v,
        rx: room.pool.rx * u,
        rz: room.pool.rz * v,
        ice: !!room.pool.ice,
      },
    };
  }

  const homes = {} as ZooPlan['homes'];
  for (const [key, [room, x, z, rx, rz, radius]] of Object.entries(HOMES) as [
    HomeId,
    readonly [RoomId, number, number, number, number, number],
  ][]) {
    const at = rooms[room];
    homes[key] = { room, x: at.x + near * x * u, z: at.z + z * v, rx: rx * u, rz: rz * v, radius };
  }

  const promenade: Spot[] = [];
  const across = [-8, -6, -4, -2, 0, 2, 4, 6, 8];
  // The side of the bridges has these instead of a way around the middle row.
  const [first, last] = [
    joined && half === 'east' ? -FOOT : -10.2,
    joined && half === 'west' ? FOOT : 10.2,
  ];
  const south = [first, ...across, last].map((x) => place(x, SOUTH_ROW));
  const north = [last, ...across.reverse(), first].map((x) => place(x, NORTH_ROW));
  const east = [place(11.35, 1.7), place(11.45, 0), place(11.35, -1.8)];
  const west = [place(-11.2, -1.8), place(-11.3, 0), place(-11.2, 1.7)];
  if (!joined) promenade.push(...south, ...east, ...north, ...west);
  else if (half === 'east') promenade.push(...south, ...east, ...north);
  else promenade.push(...north, ...west, ...south);

  return {
    half,
    near,
    u,
    v,
    width,
    depth,
    rooms,
    homes,
    promenade,
    closed: !joined,
    entrance: [place(0, 8.4), place(0, 7), place(0.1, 5.2), place(0, 2.76)],
    bend,
    place,
  };
}

/** Whether a point is inside a closed outline. */
export function isInside(outline: readonly Spot[], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ax, az] = outline[i]!;
    const [bx, bz] = outline[j]!;
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  }
  return inside;
}

/** Distance from a point to the nearest stretch of a closed outline. */
export function edgeDistance(outline: readonly Spot[], x: number, z: number): number {
  let best = Infinity;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ax, az] = outline[j]!;
    const [bx, bz] = outline[i]!;
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}
