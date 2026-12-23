import { LAYOUT } from '../layout.ts';
import { HEIGHT } from '../plan.ts';
import type { Random } from '../random.ts';
import { DECK, STAIRS, zooBridges } from '../zooBridges.ts';
import type { Builder } from './builder.ts';
import { COLORS, FLOWERS, pick } from './colors.ts';
import { isFree } from './ground.ts';
import { addBush, addFlower, addTree } from './plants.ts';

const SITE = LAYOUT.zooWest;

/** Where the other half of the zoo is, and the strip in front of it that no tree may hide. */
export function isInZooWest(x: number, z: number, margin = 0): boolean {
  if (!SITE) return false;
  const dx = x - SITE.x;
  const dz = z - SITE.z;
  const front = margin > 0 ? 2.2 : 0;
  return (
    dx > -SITE.width / 2 - margin &&
    dx < SITE.width / 2 + margin + front &&
    dz > -SITE.depth / 2 - margin &&
    dz < SITE.depth / 2 + margin + front
  );
}

const WIDTH = 1.24;
const STEPS = 11;

/** Red arches with wooden decks, high enough for a steam engine and its chimney. */
export function addZooBridges(b: Builder): void {
  if (!SITE) return;
  for (const { east, west } of zooBridges(LAYOUT.sites.zoo, SITE)) {
    const dx = west.x - east.x;
    const dz = west.z - east.z;
    const length = Math.hypot(dx, dz);
    // Local +x goes from the east to the west.
    b.place(east.x, HEIGHT.country, east.z, Math.atan2(-dz, dx));
    const flat = length - 2 * STAIRS;
    b.box(flat, 0.14, WIDTH, 0xe2b477, length / 2, DECK - 0.14, 0);
    for (let i = 1; i < 14; i++)
      b.box(0.04, 0.02, WIDTH, 0xc4925a, STAIRS + (flat * i) / 14, DECK - 0.005, 0);
    for (const end of [0, 1]) {
      const at = (t: number) => (end ? length - t : t);
      for (let i = 0; i < STEPS; i++) {
        const t = ((i + 0.5) / STEPS) * STAIRS;
        const y = ((i + 0.5) / STEPS) * DECK;
        b.box(STAIRS / STEPS + 0.05, 0.09, WIDTH, i % 2 ? 0xe2b477 : 0xd3a164, at(t), y - 0.09, 0);
      }
      // Posts beside the tracks and halfway up the stairs.
      for (const s of [-1, 1]) {
        b.box(0.14, DECK, 0.14, COLORS.red, at(STAIRS - 0.05), 0, s * (WIDTH / 2 - 0.02));
        b.box(0.1, DECK / 2, 0.1, COLORS.red, at(STAIRS / 2), 0, s * (WIDTH / 2 - 0.02));
        const side = s * (WIDTH / 2 + 0.03);
        b.bar([at(0), 0.02, side], [at(STAIRS), DECK - 0.06, side], 0.08, COLORS.red);
        b.bar([at(0), 0.5, side], [at(STAIRS), DECK + 0.46, side], 0.045, COLORS.red);
        for (let i = 0; i <= 4; i++)
          b.box(0.06, 0.48, 0.06, COLORS.red, at((i / 4) * STAIRS), (i / 4) * DECK, side);
        b.ball(0.1, COLORS.yellow, at(0), 0.52, side, 0);
      }
    }
    for (const s of [-1, 1]) {
      const side = s * (WIDTH / 2 + 0.03);
      b.box(flat, 0.16, 0.08, COLORS.red, length / 2, DECK - 0.16, side);
      b.box(flat, 0.06, 0.06, COLORS.red, length / 2, DECK + 0.45, side);
      for (let i = 1; i < 8; i++)
        b.box(0.05, 0.46, 0.05, COLORS.red, STAIRS + (flat * i) / 8, DECK, side);
    }
  }
}

/** The woods go on around the new part of the zoo. */
export function addZooWoods(b: Builder, random: Random): void {
  if (!SITE) return;
  const taken: { x: number; z: number; r: number }[] = [];
  const claim = (x: number, z: number, r: number) => {
    if (!isFree(x, z, r) || taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + r)) return false;
    taken.push({ x, z, r });
    return true;
  };
  for (let i = 0; i < 700; i++) {
    const x = SITE.x + (random() - 0.5) * (SITE.width + 26) - 3;
    const z = SITE.z + (random() - 0.5) * (SITE.depth + 26);
    const kind = random();
    // Not among the woods that were there already.
    if (x > -47.5 || isInZooWest(x, z, 0.9)) continue;
    const clump = Math.sin(x * 0.4 + 2) + Math.sin(z * 0.37 - x * 0.1);
    if (kind < 0.35) {
      if (claim(x, z, 0.15)) addFlower(b, x, HEIGHT.country, z, pick(FLOWERS, random), 0.16);
    } else if (kind < 0.45) {
      if (claim(x, z, 0.4)) addBush(b, random, x, HEIGHT.country, z);
    } else if (clump > -0.3) {
      const size = 0.8 + random() * 0.6;
      if (claim(x, z, size * 0.72)) addTree(b, random, x, HEIGHT.country, z, size);
    }
  }
}
