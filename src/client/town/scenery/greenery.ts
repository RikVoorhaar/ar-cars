import { LAYOUT } from '../layout.ts';
import {
  blocks,
  HEIGHT,
  isHarbor,
  isRiver,
  NODES,
  PLAN,
  RIVER,
  riverX,
  shifted,
  outside,
} from '../plan.ts';
import { isInFarm } from '../farmland.ts';
import { isInRace } from '../race.ts';
import { createRandom, type Random } from '../random.ts';
import { isInSite } from '../site.ts';
import { isInSpooky } from '../spooky.ts';
import { Builder } from './builder.ts';
import { COLORS, FLOWERS, nth, pick } from './colors.ts';
import { hidesStreet, isFree, isTrack, surfaceAt } from './ground.ts';
import { hillHeight } from './landmarks.ts';
import {
  addBush,
  addFence,
  addFlower,
  addFlowerBed,
  addFruitTree,
  addHedge,
  addTree,
} from './plants.ts';
import {
  addBench,
  addBike,
  addBin,
  addBusStop,
  addCampfire,
  addHydrant,
  addLamp,
  addMailbox,
  addParasol,
  addPicnic,
  addTent,
  addTrafficLight,
} from './props.ts';
import { insideBlock } from './roads.ts';
import type { WildSpots } from '../life/meadow.ts';
import { SPOTS } from '../seasonSpots.ts';
import { addSeasons, type LampPost, type SeasonBuilders } from './seasons.ts';
import { isInZooWest } from './zooWest.ts';

const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;
const { block: IN, country: OUT } = HEIGHT;

/** Remembers what stands where, so that nothing grows into something else. */
class Garden {
  private taken: { x: number; z: number; r: number }[] = [];

  /** Whatever is planted in it does not change this one. */
  copy(): Garden {
    const other = new Garden();
    other.taken = [...this.taken];
    return other;
  }

  /** Whether there is room for a round spot. */
  has(x: number, z: number, r: number): boolean {
    return isFree(x, z, r) && !this.taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + r);
  }
  /** Reserves a round spot if there is room. */
  claim(x: number, z: number, r: number): boolean {
    if (!this.has(x, z, r)) return false;
    this.take(x, z, r);
    return true;
  }
  take(x: number, z: number, r: number): void {
    this.taken.push({ x, z, r });
  }
  /** Reserves spots along a line. */
  line(x0: number, z0: number, x1: number, z1: number, r = 0.25): void {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.4);
    for (let i = 0; i <= n; i++) this.take(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n, r);
  }
}

/** Furniture with a place of its own. */
function addStreetFurniture(b: Builder, garden: Garden): LampPost[] {
  // Traffic lights on the four corners of the big junctions.
  for (const node of NODES.filter((_, i) => [1, 2, 6, 13, 14, 15].includes(i))) {
    for (const [sx, sz] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      const x = node.x + sx * 2.23;
      const z = node.z + sz * 2.23;
      addTrafficLight(b, x, HEIGHT.sidewalk, z);
      garden.take(x, z, 0.8);
    }
  }

  const put = (
    prop: (b: Builder, x: number, y: number, z: number, turn?: number) => void,
    x: number,
    z: number,
    turn = 0,
    r = 0.4,
  ) => {
    prop(b, x, insideBlock(x, z) ? IN : OUT, z, turn);
    garden.take(x, z, r);
  };
  put(addBusStop, -10.9, 19.5, 0, 0.9);
  put(addBusStop, -19.5, -2.55, 0, 0.7);
  put(addBusStop, 20, -4, 0, 0.8);
  put(addBusStop, -7, -38.1, 0, 0.9);
  put(addBusStop, 29.8, -9.1, 0, 0.9);
  put(addBusStop, 43.6, -9.1, 0, 0.9);
  put(addBusStop, 39.3, 14, 0, 0.9);
  for (const [x, z, turn] of [
    // By the pond and along the river.
    [-9.3, 8.3, 0],
    [-6.4, 8.25, 0],
    [-3.4, 8.3, 0],
    [2.7, -11.5, EAST],
    [10.9, -3.4, WEST],
    [11, -8.3, WEST],
    [2.6, 9.7, EAST],
    // By the playground, the football field and the school.
    [17.1, -2.9, 0],
    [22.8, -3.6, 0],
    [-16.4, 13.6, 0],
    [-20, 13.6, 0],
    [17.2, -12.6, 0],
  ] as const)
    put(addBench, x, z, turn, 0.45);
  for (const [x, z, turn] of [
    [17.1, -8.9, 0.2],
    [17.8, -8.9, 0.1],
    [18.5, -8.95, 0.25],
    [-3.4, 19.2, 0.1],
    [-2.7, 19.3, 0.2],
    [-2, 19.2, 0.1],
    [2.6, 11.4, 1],
  ] as const)
    put(addBike, x, z, turn, 0.35);
  for (const [x, z] of [
    [-8, 8.2],
    [16.5, -4],
    [-14.9, 13.9],
    [3.2, -12.9],
  ] as const)
    put(addBin, x, z, 0, 0.2);
  for (const [x, z, turn] of [
    [-10, -18.25, 0],
    [2.4, 0.6, EAST],
    [18, 7.9, 0],
  ] as const)
    put(addMailbox, x, z, turn, 0.25);
  for (const [x, z] of [
    [-19.6, 2.95],
    [-2.4, -13.6],
    [16.4, 14.4],
  ] as const)
    put(addHydrant, x, z, 0, 0.2);
  // Outside the ice cream shops.
  put(addParasol, 12.6, -18.8, 0, 0.55);
  put(addParasol, 8.7, -19, 0.4, 0.55);
  put(addPicnic, 10.7, -12.2, EAST * 0.9, 0.7);
  put(addPicnic, 3, 8.4, 0.3, 0.7);

  // Street lamps at the grass edge of the sidewalks, reaching over them.
  const lamps: LampPost[] = [];
  for (const [row, walk] of [...blocks, outside].entries()) {
    const edge = shifted(walk, PLAN.sidewalk / 2 + 0.12);
    let since = 3;
    edge.forEach((p, i) => {
      const q = edge[(i + 1) % edge.length]!;
      const length = Math.hypot(q.x - p.x, q.z - p.z);
      if (length > 8 && walk === outside && i === edge.length - 1) return;
      const n = Math.floor(length / 0.5);
      for (let k = 0; k < n; k++) {
        since += 0.5;
        if (since < 6.5) continue;
        const x = p.x + ((q.x - p.x) * k) / n;
        const z = p.z + ((q.z - p.z) * k) / n;
        if (x < PLAN.tunnelX + 0.5 || isRiver(x, z, 0.3) || surfaceAt(x, z) === 'road') continue;
        if (!garden.claim(x, z, 0.05)) continue;
        since = 0;
        // Towards the street, which is on the left.
        const y = insideBlock(x, z) ? IN : OUT;
        const turn = Math.atan2(p.tz, -p.tx);
        addLamp(b, x, y, z, turn);
        lamps.push({ x, y, z, turn, row });
      }
    });
  }
  return lamps;
}

function addGardens(builder: Builder, garden: Garden, random: Random): void {
  const b = builder;
  const hedge = (x0: number, z0: number, x1: number, z1: number, h?: number) => {
    addHedge(b, x0, z0, x1, z1, insideBlock((x0 + x1) / 2, (z0 + z1) / 2) ? IN : OUT, h);
    garden.line(x0, z0, x1, z1);
  };
  const fence = (x0: number, z0: number, x1: number, z1: number, color?: number) => {
    addFence(b, x0, z0, x1, z1, insideBlock((x0 + x1) / 2, (z0 + z1) / 2) ? IN : OUT, color);
    garden.line(x0, z0, x1, z1);
  };
  const bed = (x: number, z: number, w: number, d: number) => {
    addFlowerBed(b, x, insideBlock(x, z) ? IN : OUT, z, w, d, random);
    garden.line(x - w / 2, z, x + w / 2, z, d / 2 + 0.05);
  };

  // The residential block: a hedge in between, fences and beds in front of the houses.
  hedge(16.4, 11.3, 23.6, 11.3);
  hedge(20.9, 9.6, 20.9, 11.1);
  hedge(19, 11.5, 19, 14.3);
  fence(16.4, 14.5, 18.4, 14.5);
  fence(19.4, 14.5, 21.2, 14.5);
  bed(18.6, 10.6, 0.8, 0.4);
  bed(22.9, 10.3, 0.8, 0.4);
  bed(16.9, 14.1, 0.9, 0.35);
  // Homes in front of the city, separated by hedges.
  hedge(14.25, 19.4, 14.25, 21.5);
  hedge(17.55, 19.4, 17.55, 21.5);
  hedge(20.8, 19.4, 20.8, 21.4);
  hedge(10.9, 19.4, 10.9, 21.6);
  fence(11.1, 21.75, 14.1, 21.75);
  fence(14.4, 21.75, 17.4, 21.75, 0xffd9a0);
  fence(17.7, 21.75, 20.6, 21.75);
  fence(1.1, 21.7, 4.3, 21.7);
  // By the helipad.
  hedge(-18.2, -2.65, -15, -2.65, 0.28);
  // Flowers on the square's shop side, by the station, the school and the shops.
  bed(-9.4, 0, 0.9, 0.35);
  bed(-9.4, 2.95, 1.2, 0.35);
  bed(-10, 21.6, 1.3, 0.8);
  bed(-1, 20.6, 2.4, 0.5);
  bed(-1, 21.5, 2.4, 0.5);
  bed(17, -10.5, 1, 0.5);
  bed(5, -1.35, 0.35, 0.8);
  bed(-17.5, 20.9, 0.9, 0.9);

  // Orchard rows on the way to the fair, and blossoms in the parks.
  for (const [x, z, size, leaves, fruit] of [
    [-16.6, -15.6, 0.75, 0x55b84d, 0xf23f4b],
    [-18.4, -15.8, 0.75, 0x6cc644, 0xffd23f],
    [-20.2, -16, 0.75, 0x55b84d, 0xff9248],
    [-22, -16.2, 0.75, 0x6cc644, 0xf23f4b],
    [-23.8, -16.4, 0.75, 0x55b84d, 0xffd23f],
    [-17.4, -17.4, 0.75, 0x6cc644, 0xff9248],
    [-19.2, -17.6, 0.75, 0x55b84d, 0xf23f4b],
    [-21, -17.8, 0.75, 0x6cc644, 0xffd23f],
    [-22.8, -18, 0.75, 0x55b84d, 0xff9248],
    [-2.5, 14.3, 0.55, 0xffb7d0, 0xffffff],
    [11.1, 3, 0.6, 0xffb7d0, 0xffffff],
    [10.9, -1, 0.7, 0xffc9dc, 0xffffff],
    [2.8, 2.6, 0.6, 0xffb7d0, 0xffffff],
    [3.4, -10.8, 0.7, 0xffc9dc, 0xffffff],
    [2.7, 14.2, 0.55, 0xffb7d0, 0xffffff],
  ] as const) {
    if (hidesStreet(x, z, size * 1.75) || !garden.claim(x, z, size * 0.55)) continue;
    addFruitTree(b, x, insideBlock(x, z) ? IN : OUT, z, size, leaves, fruit);
  }

  // A camp site south of the hill.
  for (const [x, z, turn] of [
    [-31.2, 13.6, 0.6],
    [-28.6, 13.2, 0.9],
    [-29.6, 16.6, 0.7],
  ] as const) {
    addTent(b, x, OUT, z, turn);
    garden.take(x, z, 1.1);
  }
  addCampfire(b, -29.8, OUT, 14.7);
  garden.take(-29.8, 14.7, 0.6);

  // Tulip fields and hay in the countryside beyond the railway.
  const tulips = (x: number, z: number, rows: number, length: number) => {
    const b = isInSpooky(x, z) ? new Builder(String) : builder;
    b.place(x, OUT, z);
    b.box(length + 0.6, 0.03, rows * 0.7 + 0.3, 0x79bd4c, 0, 0, 0);
    for (let i = 0; i < rows; i++) {
      const color = nth(FLOWERS, i);
      const at = (i - (rows - 1) / 2) * 0.7;
      b.box(length, 0.13, 0.42, COLORS.hedge, 0, 0, at);
      const n = Math.round(length / 0.36);
      for (let k = 0; k < n; k++)
        b.gem(0.15, color, ((k + 0.5) / n - 0.5) * length, 0.12, at + (k % 2 ? 0.08 : -0.08));
    }
    garden.take(x, z, Math.hypot(length, rows * 0.7) / 2);
  };
  tulips(-12, 30, 7, 11);
  // The yard around the church with the onion domes.
  garden.take(-4.6, -30.2, 4.4);
}

/** Trees, bushes and flowers wherever there is room and nothing hides behind them. */
function addWild(b: Builder, garden: Garden, random: Random): void {
  const { minX, maxX, minZ, maxZ } = LAYOUT.bounds;
  const height = (x: number, z: number) => (insideBlock(x, z) ? IN : OUT);
  const nearHill = (x: number, z: number) =>
    hillHeight(x, z) > 0 || (x < -28 && Math.abs(z - 5.3) < 2.5);

  // Between the streets.
  for (let i = 0; i < 3400; i++) {
    const x = -40 + random() * 94;
    const z = -42 + random() * 64.5;
    if (nearHill(x, z)) continue;
    const kind = random();
    if (kind < 0.35) {
      const size = 0.5 + random() * 0.35;
      if (!hidesStreet(x, z, size * 1.8) && garden.claim(x, z, size * 0.74))
        addTree(b, random, x, height(x, z), z, size);
    } else if (kind < 0.5) {
      if (garden.claim(x, z, 0.42)) addBush(b, random, x, height(x, z), z);
    } else if (garden.claim(x, z, 0.15)) addFlower(b, x, height(x, z), z, pick(FLOWERS, random));
  }

  // The countryside: woods in clumps, thinner further away. What would grow in one of the areas
  // outside is not drawn, but keeps its place so that everything else does too.
  const nowhere = new Builder(String);
  const country = b;
  for (let i = 0; i < 4200; i++) {
    const x = (minX + maxX) / 2 + (random() - 0.5) * 140;
    const z = (minZ + maxZ) / 2 + (random() - 0.5) * 112;
    const b =
      isInSpooky(x, z, 0.8) ||
      isInZooWest(x, z, 0.8) ||
      isInRace(x, z, 0.8) ||
      isInSite(x, z, 2.5) ||
      isInFarm(x, z, 0.8)
        ? nowhere
        : country;
    const gap = Math.max(minX + 1.5 - x, x - maxX + 1, minZ + 1 - z, z - maxZ + 1);
    if (gap < 0 || nearHill(x, z)) continue;
    const front = x > maxX - 1 || z > maxZ - 1;
    const clump = Math.sin(x * 0.33 + 1) + Math.sin(z * 0.4 - x * 0.12);
    const kind = random();
    if (kind < 0.3) {
      if (gap < 14 && garden.claim(x, z, 0.15))
        addFlower(b, x, OUT, z, pick(FLOWERS, random), 0.16);
    } else if (kind < 0.36) {
      if (garden.claim(x, z, 0.4)) addBush(b, random, x, OUT, z);
    } else if (clump > (front ? 0.45 : 0.1) && gap > (front ? 2.5 : -99)) {
      const size = 0.8 + random() * 0.6;
      if (!hidesStreet(x, z, size * 1.8) && garden.claim(x, z, size * 0.72))
        addTree(b, random, x, OUT, z, size);
    }
  }
  // Woods beyond the farm.
  const south = createRandom(41);
  for (let i = 0; i < 900; i++) {
    const x = 14 + south() * 56;
    const z = 29 + south() * 58;
    if (isInFarm(x, z, 0.8)) continue;
    const size = 0.75 + south() * 0.55;
    const clump = Math.sin(x * 0.4 + 2) + Math.sin(z * 0.45 + x * 0.2);
    if (south() < 0.25) {
      if (garden.claim(x, z, 0.15)) addFlower(b, x, OUT, z, pick(FLOWERS, south), 0.16);
    } else if (clump > 0 && garden.claim(x, z, size * 0.74)) addTree(b, south, x, OUT, z, size);
  }
  // Between the last tracks and the sea.
  for (let i = 0; i < 700; i++) {
    const x = 54 + random() * 20;
    const z = -44 + random() * 71;
    const kind = random();
    if (kind < 0.2) {
      const size = 0.5 + random() * 0.35;
      if (!hidesStreet(x, z, size * 1.8) && garden.claim(x, z, size * 0.74))
        addTree(b, random, x, OUT, z, size);
    } else if (kind < 0.4) {
      if (garden.claim(x, z, 0.42)) addBush(b, random, x, OUT, z);
    } else if (garden.claim(x, z, 0.15)) addFlower(b, x, OUT, z, pick(FLOWERS, random));
  }
  // Reeds along the water.
  for (let i = 0; i < 62; i++) {
    const z = -42 + random() * 66;
    const side = random() < 0.5 ? -1 : 1;
    const x = riverX(z) + side * (RIVER.water + 0.03);
    if (
      surfaceAt(x, z) !== 'grass' ||
      isTrack(x, z) ||
      (side > 0 && isHarbor(x, z, 0.5)) ||
      [0.6, 12.6].some((v) => Math.abs(v - z) < 1.3)
    )
      continue;
    b.place(x, RIVER.level, z, random() * 6);
    for (let k = 0; k < 3; k++) {
      const h = 0.45 + random() * 0.35;
      b.cone(0.05, 0, h, COLORS.hedge, (k - 1) * 0.1, 0, (k % 2) * 0.08, 3);
    }
  }
}

/** With `seasons` it also plants what is only there in one of them, and returns where there is room. */
export function addGreenery(b: Builder, random: Random, seasons?: SeasonBuilders): WildSpots {
  const garden = new Garden();
  const lamps = addStreetFurniture(b, garden);
  addGardens(b, garden, random);
  addWild(b, garden, random);
  if (!seasons) return {};
  for (const { x, z, r } of Object.values(SPOTS)) garden.take(x, z, r);
  let season = garden.copy();
  const height = (x: number, z: number) => (insideBlock(x, z) ? IN : OUT);
  const elsewhere = (x: number, z: number) =>
    isInSpooky(x, z, 0.8) ||
    isInZooWest(x, z, 0.8) ||
    isInRace(x, z, 0.8) ||
    isInSite(x, z, 2.5) ||
    isInFarm(x, z, 0.8);
  const spots = addSeasons(
    seasons,
    {
      claim: (x, z, r) => season.claim(x, z, r),
      clear: () => (season = garden.copy()),
      height,
      hides: hidesStreet,
      elsewhere,
    },
    lamps,
    createRandom(44),
  );
  // Winter came last, so this is what is still free then.
  const winter = season;
  return {
    ...spots,
    clearing(x, z, room, reach) {
      for (let r = 0; r <= reach; r += 0.3) {
        const n = Math.max(1, Math.round(r * 12));
        for (let i = 0; i < n; i++) {
          const u = x + Math.cos((i / n) * Math.PI * 2) * r;
          const v = z + Math.sin((i / n) * Math.PI * 2) * r;
          if (hillHeight(u, v) === 0 && !elsewhere(u, v) && winter.has(u, v, room))
            return { x: u, y: height(u, v), z: v };
        }
      }
      return null;
    },
  };
}
