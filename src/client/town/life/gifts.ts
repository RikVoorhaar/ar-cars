import type { Sculpt } from './sculpt.ts';

const PAPER = [
  [0xf2545b, 0xffd23f],
  [0x3d8bfd, 0xffffff],
  [0x3ddc84, 0xf2545b],
  [0xffd23f, 0x9b5de5],
  [0x9b5de5, 0xffffff],
  [0xff6f91, 0x1fb6a6],
] as const;

/** A present with a ribbon and a bow; `look` picks the paper. The place is that of its bottom. */
export function gift(s: Sculpt, look: number, size: number, x: number, y: number, z: number): void {
  const [paper, ribbon] = PAPER[look % PAPER.length]!;
  const h = size * (look % 3 ? 0.8 : 1.15);
  const turn = [0, look * 0.7, 0] as const;
  s.box(size, h, size, paper, x, y + h / 2, z, turn);
  s.box(size * 1.04, h * 1.02, size * 0.2, ribbon, x, y + h / 2, z, turn);
  s.box(size * 0.2, h * 1.03, size * 1.04, ribbon, x, y + h / 2, z, turn);
  s.dot(size * 0.17, ribbon, x - size * 0.13, y + h * 1.08, z);
  s.dot(size * 0.17, ribbon, x + size * 0.13, y + h * 1.08, z);
}
