import type { Random } from '../random.ts';

export const GRASS = 0x8fd45f;
export const COLORS = {
  grassLight: 0x9fde6e,
  grassDark: 0x83c955,
  hill: 0x7cc452,
  road: 0x6d7687,
  marking: 0xffffff,
  sidewalk: 0xf3e6cf,
  paving: 0xffe3b8,
  trunk: 0x9a6a43,
  wood: 0xc98d57,
  pine: 0x3fa368,
  hedge: 0x4fae58,
  water: 0x5cc8f2,
  foam: 0x9be2fb,
  sand: 0xf7dfa0,
  stone: 0xd9c7b0,
  glass: 0xaee6ff,
  dark: 0x3a3550,
  metal: 0x8d97a8,
  white: 0xffffff,
  cream: 0xfff6e5,
  red: 0xf2545b,
  blue: 0x3d8bfd,
  yellow: 0xffd23f,
  orange: 0xff9248,
  pink: 0xff6f91,
  purple: 0x9b5de5,
  teal: 0x1fb6a6,
} as const;
export const LEAVES = [0x55b84d, 0x6cc644, 0x3fae5c, 0x8ccf3f] as const;
export const FLOWERS = [0xff6f91, 0xffd23f, 0xffffff, 0xb388ff, 0xff9248] as const;
export const WALLS = [0xfff1d6, 0xffd6a5, 0xbde4ff, 0xffc2d1, 0xd9f2b4, 0xfff3a8] as const;
export const ROOFS = [0xf2545b, 0x3d8bfd, 0xff9f1c, 0x9b5de5, 0x1fb6a6] as const;

export function pick<T>(items: readonly T[], random: Random): T {
  return items[Math.floor(random() * items.length)]!;
}
export const nth = <T>(items: readonly T[], i: number): T => items[i % items.length]!;
