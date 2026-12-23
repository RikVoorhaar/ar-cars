import type { Season } from '../../../shared/climate.ts';
import { hillHeight } from './landmarks.ts';
import { isHarbor, isRiver, RIVER, riverX } from '../plan.ts';
import type { Random } from '../random.ts';
import { BULBS, KIND } from '../tint.ts';
import type { Builder } from './builder.ts';
import { COLORS, nth, pick } from './colors.ts';

/** Everything that stands still and is only there in one season. */
export type SeasonBuilders = Readonly<Record<Season, Builder>>;
export interface LampPost {
  x: number;
  y: number;
  z: number;
  turn: number;
  /** Which sidewalk it belongs to: strings of lights stay on one side of the street. */
  row: number;
}
/** What the garden tells about the ground. */
export interface Ground {
  /** A free spot is taken when there is one. */
  claim(x: number, z: number, r: number): boolean;
  /** Everything claimed so far is free again: each season has the ground to itself. */
  clear(): void;
  height(x: number, z: number): number;
  hides(x: number, z: number, h: number): boolean;
  /** Areas with a gardener of their own. */
  elsewhere(x: number, z: number): boolean;
}

const LEAF = [0xe8642c, 0xf2a52c, 0xc8432f, 0xf7cf3a] as const;
const SNOW = 0xf6faff;

/** A pumpkin with ribs, a little flat. */
export function addPumpkin(b: Builder, x: number, y: number, z: number, r: number): void {
  b.place(x, y, z, x * 7);
  for (let i = 0; i < 3; i++)
    b.ball(r * 0.72, i ? 0xff8a2b : 0xf57a1c, (i - 1) * r * 0.42, r * 0.6, 0, 1, [0.8, 0.95, 1.05]);
  b.cone(r * 0.14, r * 0.09, r * 0.4, 0x6f8f3a, 0, r * 1.15, 0, 5);
}

function addMushroom(b: Builder, x: number, y: number, z: number, h: number): void {
  b.place(x, y, z);
  b.cone(h * 0.2, h * 0.15, h * 0.6, 0xfff6e5, 0, 0, 0, 6);
  b.ball(h * 0.48, 0xf0483e, 0, h * 0.5, 0, 1, [1, 0.72, 1]);
  for (const [dx, dy, dz] of [
    [0.3, 0.66, 0.16],
    [0.02, 0.82, 0.1],
    [0.1, 0.64, 0.38],
    [-0.2, 0.7, 0.24],
  ] as const)
    b.gem(h * 0.09, 0xfffdf5, dx * h, dy * h, dz * h);
}

export function addSunflower(b: Builder, x: number, y: number, z: number, h: number): void {
  b.place(x, y, z, Math.PI / 4);
  b.cone(0.03, 0.025, h, 0x5aa845, 0, 0, 0, 4);
  b.ball(0.12, 0x5fb54a, 0.1, h * 0.4, 0, 0, [1.4, 0.4, 0.8]);
  b.ball(0.12, 0x5fb54a, -0.1, h * 0.6, 0, 0, [1.4, 0.4, 0.8]);
  // The face looks at the camera, a little upwards.
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    b.box(0.11, 0.1, 0.04, 0xffc929, Math.cos(a) * 0.17, h + Math.sin(a) * 0.17 - 0.05, 0.05);
  }
  b.ball(0.135, 0x7a4a25, 0, h, 0.07, 0, [1, 1, 0.5]);
}

/** A fir tree full of lamps, with a star on top. */
export function addLitTree(b: Builder, x: number, y: number, z: number, size: number): void {
  b.place(x, y, z, 0.4, size);
  b.cone(0.12, 0.12, 0.4, COLORS.trunk, 0, 0, 0, 6);
  for (let i = 0; i < 4; i++) {
    const r = 0.95 - i * 0.21;
    const from = 0.3 + i * 0.52;
    b.as(KIND.plain, () => b.cone(r, r * 0.3, 0.72, 0x2f8f5a, 0, from, 0, 9));
    const n = 8 - i;
    for (let k = 0; k < n; k++) {
      const a = ((k + i * 0.5) / n) * Math.PI * 2;
      b.as(KIND.bulb, () =>
        b.ball(
          0.075,
          nth(BULBS, k + i * 2),
          Math.cos(a) * r * 0.95,
          from + 0.06,
          Math.sin(a) * r * 0.95,
          0,
        ),
      );
    }
  }
  b.as(KIND.bulb, () => {
    b.ball(0.12, 0xffd340, 0, 2.66, 0, 0, [1.5, 1.5, 1.5]);
  });
  b.glow(0, 1.2, 0, 1.7, 0xffb45a, 0.05);
  b.glow(0, 2.66, 0, 0.7, 0xfff0a0);
}

/** Strings of colored lamps from one street lamp to the next, and a wreath on every one. */
function addStreetLights(b: Builder, lamps: readonly LampPost[]): void {
  lamps.forEach((lamp, i) => {
    b.place(lamp.x, lamp.y, lamp.z, lamp.turn);
    b.as(KIND.clear, () => {
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        b.ball(0.07, 0x2f8f5a, Math.cos(a) * 0.16, 1.18 + Math.sin(a) * 0.16, 0.06, 0);
      }
      b.box(0.14, 0.08, 0.06, COLORS.red, 0, 1, 0.1);
    });
    const next = lamps[i + 1];
    if (!next || next.row !== lamp.row) return;
    const d = Math.hypot(next.x - lamp.x, next.z - lamp.z);
    if (d > 7.6 || isRiver((lamp.x + next.x) / 2, (lamp.z + next.z) / 2, 0)) return;
    b.world((lamp.x + next.x) / 2, (lamp.z + next.z) / 2);
    const n = 9;
    const at = (t: number): [number, number, number] => [
      lamp.x + (next.x - lamp.x) * t,
      lamp.y + (next.y - lamp.y) * t + 1.42 - Math.sin(t * Math.PI) * 0.34,
      lamp.z + (next.z - lamp.z) * t,
    ];
    for (let k = 0; k < 6; k++) b.bar(at(k / 6), at((k + 1) / 6), 0.018, 0x4d6a8c);
    b.as(KIND.bulb, () => {
      for (let k = 0; k < n; k++) {
        const [x, y, z] = at((k + 0.5) / n);
        b.ball(0.062, nth(BULBS, k + i), x, y - 0.05, z, 0);
      }
    });
    const [x, y, z] = at(0.5);
    b.glow(x, y, z, 1.1, nth([0xff9a6a, 0xffd257, 0x7ac8ff, 0xff8ab8], i));
  });
}

/** Ice along both banks of the river, with ragged edges. The middle stays open for the boat. */
function addRiverIce(b: Builder): void {
  const wobble = (z: number, side: number) =>
    0.42 + 0.16 * Math.sin(z * 2.1 + side) + 0.1 * Math.sin(z * 5.3 + side * 2);
  b.as(KIND.clear, () => {
    for (const side of [-1, 1])
      for (let from = -46; from < 40; from += 6) {
        const zs = Array.from({ length: 13 }, (_, i) => from + i * 0.5).filter(
          (z) => side < 0 || !isHarbor(riverX(z) + 1.5, z, 0.4),
        );
        if (zs.length < 2 || zs.at(-1)! - zs[0]! > (zs.length - 1) * 0.5 + 0.01) continue;
        b.world(riverX(from), from);
        b.ribbon(
          zs.map((z) => ({ x: riverX(z) + side * (RIVER.water + 0.12), z })),
          RIVER.level + 0.05,
          zs.map((z) => ({ x: riverX(z) + side * (RIVER.water - wobble(z, side)), z })),
          RIVER.level + 0.035,
          0xeaf6ff,
        );
      }
  });
}

/** Spreads the things of each season over whatever ground is still free. */
export function addSeasons(
  { spring, summer, autumn, winter }: SeasonBuilders,
  ground: Ground,
  lamps: readonly LampPost[],
  random: Random,
): void {
  const anywhere = (count: number, put: (x: number, y: number, z: number) => void) => {
    for (let i = 0; i < count; i++) {
      const x = -44 + random() * 104;
      const z = -47 + random() * 82;
      if (hillHeight(x, z) > 0 || ground.elsewhere(x, z)) continue;
      put(x, ground.height(x, z), z);
    }
  };
  const free = (x: number, z: number, r: number) => ground.claim(x, z, r);

  anywhere(1500, (x, y, z) => {
    if (!free(x, z, 0.3)) return;
    const color = pick([0xffd23f, 0xff6f91, 0xb388ff, 0xffffff, 0xff9248], random);
    spring.place(x, y, z, random() * 6);
    for (let i = 0; i < 6; i++) {
      const a = i * 2.4;
      const r = 0.07 + i * 0.045;
      const h = 0.1 + random() * 0.1;
      const [dx, dz] = [Math.cos(a) * r, Math.sin(a) * r];
      spring.box(0.025, h, 0.025, 0x5fb54a, dx, 0, dz);
      spring.gem(0.075, color, dx, h, dz);
    }
  });

  ground.clear();
  anywhere(420, (x, y, z) => {
    if (random() < 0.5) {
      if (ground.hides(x, z, 1.1) || !free(x, z, 0.4)) return;
      for (let i = 0; i < 3; i++)
        addSunflower(
          summer,
          x + Math.cos(i * 2.1) * 0.22,
          y,
          z + Math.sin(i * 2.1) * 0.22,
          0.75 + random() * 0.45,
        );
    } else if (random() < 0.22 && free(x, z, 0.75)) {
      // A picnic on a checkered cloth.
      summer.place(x, y, z, random() * 1.5);
      for (let i = 0; i < 4; i++)
        for (let k = 0; k < 4; k++)
          summer.box(
            0.25,
            0.012,
            0.25,
            (i + k) % 2 ? COLORS.red : 0xffffff,
            (i - 1.5) * 0.25,
            0.01,
            (k - 1.5) * 0.25,
          );
      summer.box(0.26, 0.16, 0.2, 0xc98d57, -0.2, 0.02, -0.2);
      summer.ball(0.11, 0x3fae5c, 0.18, 0.1, -0.12, 1, [1.4, 1, 1]);
      summer.cone(0.09, 0.09, 0.04, 0xffffff, 0.15, 0.02, 0.24, 8);
      summer.gem(0.06, COLORS.red, 0.15, 0.06, 0.24);
    }
  });

  ground.clear();
  anywhere(900, (x, y, z) => {
    const kind = random();
    if (kind < 0.3) {
      if (!free(x, z, 0.3)) return;
      addMushroom(autumn, x, y, z, 0.24 + random() * 0.14);
      addMushroom(autumn, x + 0.2, y, z + 0.08, 0.15 + random() * 0.08);
    } else if (kind < 0.45) {
      if (!free(x, z, 0.42)) return;
      addPumpkin(autumn, x, y, z, 0.24 + random() * 0.1);
      if (random() < 0.6) addPumpkin(autumn, x + 0.36, y, z + 0.14, 0.16);
    } else if (kind < 0.6) {
      // A heap of leaves.
      if (!free(x, z, 0.45)) return;
      autumn.place(x, y, z, random() * 6);
      autumn.ball(0.42, nth(LEAF, Math.floor(random() * 4)), 0, 0, 0, 1, [1, 0.55, 1]);
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4;
        autumn.ball(
          0.13,
          nth(LEAF, i),
          Math.cos(a) * (0.15 + i * 0.045),
          0.2 - i * 0.02,
          Math.sin(a) * (0.15 + i * 0.045),
          0,
          [1, 0.5, 1],
        );
      }
    } else {
      // Loose leaves lie anywhere, also under trees.
      if (isRiver(x, z, 0.3)) return;
      if (!free(x, z, 0.05)) return;
      autumn.place(x, y, z, random() * 6);
      for (let i = 0; i < 5; i++)
        autumn.gem(
          0.09,
          nth(LEAF, i + Math.floor(x * 3 + 90)),
          (random() - 0.5) * 0.9,
          -0.02,
          (random() - 0.5) * 0.9,
        );
    }
  });

  ground.clear();
  anywhere(700, (x, y, z) => {
    if (random() < 0.12) {
      if (!ground.hides(x, z, 1.8) && free(x, z, 0.55))
        addLitTree(winter, x, y, z, 0.5 + random() * 0.2);
      return;
    }
    const r = 0.25 + random() * 0.3;
    if (!free(x, z, r)) return;
    winter.place(x, y, z, random() * 6);
    winter.as(KIND.clear, () => {
      winter.ball(r, SNOW, 0, -0.03, 0, 1, [1.25, 0.5, 1]);
      winter.ball(r * 0.6, SNOW, r * 0.8, -0.03, r * 0.2, 1, [1.2, 0.5, 1]);
    });
  });
  addStreetLights(winter, lamps);
  addRiverIce(winter);
}
