import { sculpt, type Sculpt } from './sculpt.ts';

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

export const PAPERS = PAPER.length;
/** The same without its lid, 1 wide, so that it can be opened. `height` is where the lid goes. */
export function giftBox(look: number): { shape: Sculpt; height: number } {
  const [paper, ribbon] = PAPER[look]!;
  const h = look % 3 ? 0.68 : 0.95;
  const shape = sculpt()
    .box(1, h, 1, paper, 0, h / 2, 0)
    .box(1.04, h, 0.2, ribbon, 0, h / 2, 0)
    .box(0.2, h, 1.04, ribbon, 0, h / 2, 0);
  return { shape, height: h };
}
export function giftLid(look: number): Sculpt {
  const [paper, ribbon] = PAPER[look]!;
  return sculpt()
    .box(1.12, 0.2, 1.12, paper, 0, 0.1, 0)
    .box(1.15, 0.21, 0.2, ribbon, 0, 0.105, 0)
    .box(0.2, 0.21, 1.15, ribbon, 0, 0.105, 0)
    .ball(0.17, ribbon, -0.17, 0.3, 0, [1.25, 0.8, 0.7], 6)
    .ball(0.17, ribbon, 0.17, 0.3, 0, [1.25, 0.8, 0.7], 6)
    .dot(0.09, ribbon, 0, 0.27, 0);
}
