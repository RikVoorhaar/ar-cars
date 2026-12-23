import { PALETTE } from './common.ts';
import { sculpt, type Sculpt } from './sculpt.ts';

/** The machines of the construction site, made up like all toys here. Everything looks at +z. */

const DARK = 0x474a57;
const GLASS = 0x8ed8ff;
const STEEL = 0x8f95a3;
const AMBER = 0xf5b81f;
export const DIRT = 0xb98352;
const ACROSS = [0, 0, Math.PI / 2] as const;

/** Where wheels are: [aside, along, radius]. */
export type Wheels = readonly (readonly [number, number, number])[];
export const TRUCK_WHEELS: Wheels = [
  [0.44, 0.82, 0.25],
  [0.44, -0.3, 0.25],
  [0.44, -0.84, 0.25],
];
/** The part of a truck that tips, turns or lifts, and where it is attached. */
export const TIP = { y: 0.52, z: -1.16 };

export const truckWheel = (r: number, color: number): Sculpt =>
  sculpt()
    .tube(r, r, 0.22, 0x2f2c3f, 0, 0, 0, ACROSS, 10)
    .tube(r * 0.5, r * 0.5, 0.25, color, 0, 0, 0, ACROSS, 6);

/** Cab and frame that all trucks share; 2.5 long. */
export function truck(color: number, accent: number): Sculpt {
  return sculpt()
    .box(0.6, 0.16, 2.3, DARK, 0, 0.36, -0.06)
    .box(0.94, 0.42, 0.74, color, 0, 0.52, 0.84)
    .box(0.9, 0.42, 0.54, color, 0, 0.9, 0.74)
    .box(0.76, 0.3, 0.5, GLASS, 0, 0.93, 0.79)
    .box(0.94, 0.26, 0.36, GLASS, 0, 0.93, 0.76)
    .box(0.98, 0.08, 0.66, accent, 0, 1.14, 0.74)
    .box(0.98, 0.13, 0.12, accent, 0, 0.32, 1.2)
    .tube(0.09, 0.1, 0.14, PALETTE.orange, 0, 1.24, 0.7, undefined, 8)
    .tube(0.05, 0.05, 0.7, STEEL, 0.4, 0.95, 0.4, undefined, 6)
    .eyes(0.15, 0.58, 1.21, 0.25);
}

/** The bed of a dump truck, hinged at its back. */
export function tipper(color: number): Sculpt {
  const s = sculpt()
    .box(0.96, 0.1, 1.55, color, 0, 0.05, 0.78)
    .box(0.96, 0.5, 0.09, color, 0, 0.3, 1.52)
    .box(0.8, 0.08, 0.36, color, 0, 0.58, 1.64);
  for (const x of [-0.45, 0.45]) {
    s.box(0.08, 0.42, 1.5, color, x, 0.28, 0.76);
    for (const z of [0.25, 0.7, 1.15]) s.box(0.06, 0.4, 0.09, AMBER, x * 1.13, 0.27, z);
  }
  return s;
}
export const heapOfDirt = (): Sculpt =>
  sculpt()
    .ball(0.42, DIRT, 0, 0, 0.72, [0.95, 0.75, 1.6], 7)
    .dot(0.12, 0x9a6b42, 0.14, 0.28, 0.6)
    .dot(0.1, 0xd2a273, -0.16, 0.26, 0.95);

/** The box of a garbage truck, with a mouth at its back. */
export function compactor(color: number, accent: number): Sculpt {
  const s = sculpt()
    .box(0.94, 0.86, 1.3, color, 0, 0.45, 0.94)
    .box(0.96, 0.66, 0.44, accent, 0, 0.32, 0.12)
    .box(0.78, 0.4, 0.06, 0x2f2c3f, 0, 0.32, -0.11)
    .box(0.98, 0.1, 1.32, accent, 0, 0.12, 0.94);
  // Three arrows that chase each other.
  for (const side of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      s.cone(
        0.1,
        0.2,
        0xffffff,
        side * 0.47,
        0.52 + Math.sin(a) * 0.17,
        0.94 + Math.cos(a) * 0.17,
        [-a, 0, 0],
        3,
      );
    }
  return s;
}
export const wheelieBin = (color: number): Sculpt =>
  sculpt()
    .tube(0.2, 0.15, 0.42, color, 0, 0, 0, [0, Math.PI / 4, 0], 4)
    .box(0.32, 0.05, 0.34, PALETTE.yellow, 0, 0.23, 0)
    .tube(0.06, 0.06, 0.3, 0x2f2c3f, 0, -0.2, -0.11, ACROSS, 6);

/** A drum that turns around z, with a stripe that winds around it. */
export function drum(color: number, accent: number): Sculpt {
  const s = sculpt()
    .tube(0.44, 0.44, 0.6, color, 0, 0, 0, [Math.PI / 2, 0, 0], 10)
    .tube(0.44, 0.26, 0.38, color, 0, 0, 0.49, [-Math.PI / 2, 0, 0], 10)
    .tube(0.44, 0.2, 0.5, color, 0, 0, -0.55, [Math.PI / 2, 0, 0], 10);
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7;
    s.box(0.24, 0.07, 0.13, accent, Math.sin(a) * 0.43, Math.cos(a) * 0.43, -0.3 + i * 0.075, [
      0,
      0,
      -a,
    ]);
  }
  return s;
}
export const chute = (accent: number): Sculpt =>
  sculpt()
    .box(0.5, 0.5, 0.12, DARK, 0, 0.62, 0.34)
    .box(0.5, 0.3, 0.12, DARK, 0, 0.5, -0.72)
    .bar([0, 0.72, -1.05], [0, 0.4, -1.3], 0.1, accent, 6);

/** Crawler tracks. */
export function crawler(length: number, apart: number): Sculpt {
  const s = sculpt().box(apart * 1.6, 0.16, length * 0.6, DARK, 0, 0.26, 0);
  for (const x of [-apart, apart]) {
    s.box(0.26, 0.28, length, DARK, x, 0.17, 0);
    for (const z of [-1, 1]) s.tube(0.155, 0.155, 0.26, DARK, x, 0.17, (z * length) / 2, ACROSS, 9);
    for (const z of [-0.33, 0, 0.33])
      s.tube(0.09, 0.09, 0.29, 0xb5bac6, x, 0.16, z * length, ACROSS, 7);
  }
  return s;
}

/** What turns on top of the tracks of a digger. */
export const diggerCab = (color: number): Sculpt =>
  sculpt()
    .box(1.02, 0.36, 1.2, color, 0, 0.54, -0.14)
    .box(1, 0.32, 0.4, AMBER, 0, 0.86, -0.54)
    .box(0.5, 0.64, 0.6, color, -0.24, 1.02, 0.08)
    .box(0.4, 0.42, 0.64, GLASS, -0.24, 1.08, 0.09)
    .box(0.53, 0.42, 0.46, GLASS, -0.24, 1.08, 0.07)
    .box(0.58, 0.08, 0.7, PALETTE.white, -0.24, 1.38, 0.08)
    .tube(0.08, 0.09, 0.12, PALETTE.orange, -0.24, 1.47, -0.05, undefined, 8)
    .tube(0.05, 0.05, 0.34, DARK, 0.34, 1.16, -0.52, undefined, 6)
    .eyes(0.15, 0.62, 0.48, 0.27);
export const diggerBoom = (color: number): Sculpt =>
  sculpt()
    .box(0.18, 0.23, 1.35, color, 0, 0, 0.64)
    .bar([0, 0.16, 0.25], [0, 0.18, 1], 0.05, STEEL)
    .ball(0.14, DARK, 0, 0, 1.3, undefined, 6);
export const diggerStick = (): Sculpt =>
  sculpt().box(0.15, 0.18, 1, AMBER, 0, 0, 0.46).bar([0, 0.13, 0.1], [0, 0.13, 0.7], 0.04, STEEL);
export function diggerBucket(): Sculpt {
  const s = sculpt()
    .box(0.46, 0.34, 0.09, STEEL, 0, -0.1, 0.15)
    .box(0.46, 0.09, 0.34, STEEL, 0, -0.27, 0);
  for (const x of [-0.21, 0.21]) s.box(0.05, 0.32, 0.32, STEEL, x, -0.13, 0);
  for (const x of [-0.16, 0, 0.16])
    s.cone(0.05, 0.14, 0xffffff, x, -0.27, -0.22, [-Math.PI / 2, 0, 0], 4);
  return s;
}
export const scoop = (): Sculpt => sculpt().ball(0.21, DIRT, 0, -0.1, -0.02, [0.95, 0.8, 0.8], 7);

export function bulldozer(color: number): Sculpt {
  return crawler(1.35, 0.44)
    .box(0.62, 0.42, 0.95, color, 0, 0.58, 0.3)
    .box(0.8, 0.3, 0.7, color, 0, 0.5, -0.4)
    .box(0.64, 0.56, 0.6, color, 0, 0.92, -0.32)
    .box(0.54, 0.36, 0.63, GLASS, 0, 0.98, -0.3)
    .box(0.67, 0.36, 0.46, GLASS, 0, 0.98, -0.32)
    .box(0.76, 0.08, 0.74, PALETTE.white, 0, 1.24, -0.3)
    .tube(0.08, 0.09, 0.12, PALETTE.orange, 0, 1.33, -0.3, undefined, 8)
    .tube(0.055, 0.055, 0.4, DARK, 0.2, 0.95, 0.42, undefined, 6)
    .eyes(0.15, 0.66, 0.79, 0.19);
}
export const blade = (): Sculpt =>
  sculpt()
    .box(1.4, 0.4, 0.1, AMBER, 0, 0.28, 1.12)
    .box(1.4, 0.1, 0.2, STEEL, 0, 0.08, 1.16, [0.3, 0, 0])
    .box(0.1, 0.12, 1, DARK, -0.6, 0.24, 0.62)
    .box(0.1, 0.12, 1, DARK, 0.6, 0.24, 0.62);

/** Without its drums, which roll at z = ROLLER_DRUMS. */
export const ROLLER_DRUMS = [
  [0.68, 0.36],
  [-0.62, 0.4],
] as const;
export const steamroller = (color: number, accent: number): Sculpt =>
  sculpt()
    .tube(0.29, 0.29, 0.95, color, 0, 0.84, 0.3, [Math.PI / 2, 0, 0], 10)
    .tube(0.31, 0.31, 0.1, PALETTE.yellow, 0, 0.84, 0.74, [Math.PI / 2, 0, 0], 10)
    .tube(0.1, 0.07, 0.5, DARK, 0, 1.28, 0.55, undefined, 8)
    .tube(0.15, 0.1, 0.12, PALETTE.yellow, 0, 1.56, 0.55, undefined, 8)
    .box(0.84, 0.5, 0.62, color, 0, 0.78, -0.42)
    .box(0.98, 0.09, 1.02, accent, 0, 1.52, -0.4)
    .bar([-0.38, 1, -0.75], [-0.38, 1.5, -0.75], 0.035, PALETTE.yellow)
    .bar([0.38, 1, -0.75], [0.38, 1.5, -0.75], 0.035, PALETTE.yellow)
    .bar([-0.38, 1, -0.1], [-0.38, 1.5, -0.1], 0.035, PALETTE.yellow)
    .bar([0.38, 1, -0.1], [0.38, 1.5, -0.1], 0.035, PALETTE.yellow)
    .box(0.09, 0.3, 0.7, accent, -0.5, 0.45, 0.6)
    .box(0.09, 0.3, 0.7, accent, 0.5, 0.45, 0.6)
    .eyes(0.14, 0.9, 0.81, 0.17);
export const rollerDrum = (r: number): Sculpt => {
  const s = sculpt().tube(r, r, 0.88, 0xaab0bd, 0, 0, 0, ACROSS, 14);
  // Something that shows how it turns.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    s.dot(0.07, PALETTE.yellow, 0.44, Math.sin(a) * r * 0.6, Math.cos(a) * r * 0.6, [0.5, 1, 1]);
    s.box(0.86, 0.03, 0.05, 0xc4c9d4, 0, Math.sin(a) * r, Math.cos(a) * r, [-a, 0, 0]);
  }
  return s;
};

/** A tower crane; its arm is a shape of its own that turns on top. */
export function craneTower(height: number): Sculpt {
  const s = sculpt().box(1.3, 0.24, 1.3, 0xa9adb8, 0, 0.12, 0);
  const half = 0.2;
  for (const x of [-half, half])
    for (const z of [-half, half]) s.box(0.08, height, 0.08, PALETTE.yellow, x, height / 2, z);
  const n = Math.floor(height / 0.55);
  for (let i = 0; i < n; i++) {
    const y = 0.4 + i * 0.54;
    const lean = i % 2 ? 0.9 : -0.9;
    s.box(0.52, 0.05, 0.05, PALETTE.yellow, 0, y, half, [0, 0, lean]);
    s.box(0.05, 0.05, 0.52, PALETTE.yellow, half, y, 0, [lean, 0, 0]);
  }
  return s;
}
export function craneArm(reach: number): Sculpt {
  const s = sculpt()
    .box(0.64, 0.62, 0.6, PALETTE.white, 0, 0.1, 0.16)
    .box(0.54, 0.24, 0.06, GLASS, 0, 0.25, 0.45)
    .box(0.68, 0.24, 0.4, GLASS, 0, 0.25, 0.18)
    .box(0.24, 0.12, reach + 1.9, PALETTE.yellow, 0, 0.5, reach / 2 - 0.95)
    .box(0.08, 0.08, reach, PALETTE.yellow, 0, 0.88, reach / 2)
    .bar([0, 0.5, 0], [0, 1.45, 0], 0.07, PALETTE.yellow)
    .bar([0, 1.42, 0], [0, 0.88, reach - 0.3], 0.02, DARK, 3)
    .bar([0, 1.42, 0], [0, 0.55, -1.7], 0.02, DARK, 3)
    .box(0.6, 0.6, 0.5, STEEL, 0, 0.24, -1.55)
    .ball(0.09, PALETTE.red, 0, 1.5, 0, undefined, 6)
    .eyes(0.13, 0, 0.47, 0.17);
  for (let i = 0; i < 9; i++)
    s.bar(
      [0, 0.52, (i * reach) / 9 + 0.05],
      [0, 0.88, ((i + 0.55) * reach) / 9],
      0.025,
      0xffd23f,
      3,
    );
  return s;
}

/** A pipe along x with a rim at both ends. */
export const pipe = (r: number, length: number, color: number): Sculpt =>
  sculpt()
    .tube(r, r, length, color, 0, 0, 0, ACROSS, 10)
    .tube(r * 1.16, r * 1.16, 0.12, color, length / 2 - 0.06, 0, 0, ACROSS, 10)
    .tube(r * 0.75, r * 0.75, 0.02, 0x4a3b4f, length / 2 + 0.005, 0, 0, ACROSS, 10);
/** Standing up, open on top. */
export const standingPipe = (r: number, height: number, color: number): Sculpt =>
  sculpt()
    .tube(r, r, height, color, 0, height / 2, 0, undefined, 10)
    .tube(r * 1.18, r * 1.18, 0.14, color, 0, height - 0.07, 0, undefined, 10)
    .tube(r * 0.78, r * 0.78, 0.02, 0x4a3b4f, 0, height + 0.005, 0, undefined, 10);

/** A crane on tracks that puts pipes in the ground. */
export const layerCab = (color: number): Sculpt =>
  sculpt()
    .box(0.98, 0.44, 1.1, color, 0, 0.58, -0.1)
    .box(0.46, 0.6, 0.56, color, -0.25, 1.05, 0.12)
    .box(0.36, 0.38, 0.6, GLASS, -0.25, 1.1, 0.13)
    .box(0.49, 0.38, 0.42, GLASS, -0.25, 1.1, 0.12)
    .box(0.54, 0.08, 0.64, PALETTE.white, -0.25, 1.38, 0.12)
    .box(0.98, 0.36, 0.34, DARK, 0, 0.94, -0.5)
    .bar([0.12, 0.8, 0.3], [0.05, 2.55, 1.75], 0.045, PALETTE.white)
    .bar([0.38, 0.8, 0.3], [0.19, 2.55, 1.75], 0.045, PALETTE.white)
    .bar([0.25, 1.1, -0.5], [0.12, 2.55, 1.75], 0.018, DARK, 3)
    .ball(0.1, PALETTE.red, 0.12, 2.57, 1.75, undefined, 6)
    .eyes(0.15, 0.62, 0.46, 0.27);

/** Held by its end, pointing down along the arm. */
export const shovel = (): Sculpt =>
  sculpt()
    .bar([0, 0.16, 0], [0, -0.42, 0], 0.022, PALETTE.wood, 4)
    .box(0.17, 0.2, 0.035, STEEL, 0, -0.5, 0)
    .box(0.12, 0.035, 0.035, PALETTE.red, 0, 0.17, 0);
export const stopSign = (): Sculpt =>
  sculpt()
    .bar([0, -0.1, 0], [0, 0.62, 0], 0.025, 0xffffff, 4)
    .tube(0.21, 0.21, 0.04, 0xffffff, 0, 0.74, 0, [Math.PI / 2, 0, 0], 8)
    .tube(0.17, 0.17, 0.06, 0xf2545b, 0, 0.74, 0, [Math.PI / 2, 0, 0], 8)
    .box(0.2, 0.05, 0.08, 0xffffff, 0, 0.74, 0);
export const jackhammer = (): Sculpt =>
  sculpt()
    .box(0.42, 0.06, 0.06, DARK, 0, 0.56, 0)
    .tube(0.075, 0.075, 0.3, PALETTE.yellow, 0, 0.38, 0, undefined, 7)
    .cone(0.04, 0.28, STEEL, 0, 0.12, 0, [Math.PI, 0, 0], 5);
export const wheelbarrow = (): Sculpt =>
  sculpt()
    .tube(0.3, 0.17, 0.22, PALETTE.teal, 0, 0.36, 0.1, [0, Math.PI / 4, 0], 4)
    .ball(0.18, DIRT, 0, 0.46, 0.1, [1, 0.6, 1], 6)
    .tube(0.12, 0.12, 0.07, 0x2f2c3f, 0, 0.12, 0.4, ACROSS, 8)
    .bar([-0.13, 0.3, 0.3], [-0.16, 0.34, -0.42], 0.022, PALETTE.wood, 4)
    .bar([0.13, 0.3, 0.3], [0.16, 0.34, -0.42], 0.022, PALETTE.wood, 4)
    .bar([-0.14, 0.3, -0.1], [-0.14, 0.02, -0.14], 0.02, DARK, 4)
    .bar([0.14, 0.3, -0.1], [0.14, 0.02, -0.14], 0.02, DARK, 4);

export const toilet = (color: number): Sculpt =>
  sculpt()
    .box(0.95, 1.4, 0.07, color, 0, 0.75, -0.42)
    .box(0.07, 1.4, 0.88, color, -0.44, 0.75, 0)
    .box(0.07, 1.4, 0.88, color, 0.44, 0.75, 0)
    .box(0.95, 0.08, 0.92, 0xffffff, 0, 0.04, 0)
    .box(1.04, 0.1, 1, 0xffffff, 0, 1.49, 0)
    .tube(0.17, 0.14, 0.3, 0xffffff, 0, 0.23, -0.18, undefined, 8);
/** Hinged on the left. */
export const toiletDoor = (color: number): Sculpt => {
  const s = sculpt().box(0.8, 1.3, 0.06, color, 0.4, 0.75, 0).dot(0.05, 0xffffff, 0.7, 0.72, 0.05);
  // A heart to look through.
  for (const x of [-0.055, 0.055]) s.ball(0.075, 0xffffff, 0.4 + x, 1.12, 0.02, [1, 1, 0.4], 6);
  return s.add(
    sculpt().cone(0.12, 0.16, 0xffffff, 0, 0, 0, undefined, 6).parts[0]!,
    0xffffff,
    0.4,
    1.03,
    0.02,
    [Math.PI, 0, 0],
    [1, 1, 0.3],
  );
};
