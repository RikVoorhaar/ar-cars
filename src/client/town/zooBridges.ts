import type { Site } from './layoutTypes.ts';

/** Two footbridges from one half of the zoo over both railways to the other. */
export interface ZooBridge {
  /** At the foot of the stairs in the east and in the west. */
  east: { x: number; z: number };
  west: { x: number; z: number };
}

/** Rows of the floor plan that the bridges continue, at the foot of the stairs. */
export const FOOT = 8.7;
export const NORTH_ROW = -2.83;
export const SOUTH_ROW = 2.76;
/** Length of the stairs on the ground, and the height of the deck: trains need about 2.1. */
export const STAIRS = 3.9;
export const DECK = 2.45;

/** The paths of the floor plan wind a little. */
export const pathBend = (x: number): number => 0.3 * Math.sin(x * 0.58 + 0.6);

export function zooBridges(east: Site, west: Site): ZooBridge[] {
  const foot = (site: Site, side: 1 | -1, row: number) => {
    const x = side * FOOT * (site.width / 24);
    return { x: site.x + x, z: site.z + row * (site.depth / 17) + pathBend(x) };
  };
  return [NORTH_ROW, SOUTH_ROW].map((row) => ({
    east: foot(east, -1, row),
    west: foot(west, 1, row),
  }));
}

/** How high somebody walks at this x, above the ground of the zoo. */
export function bridgeHeight({ east, west }: ZooBridge, x: number): number {
  const up = Math.min(east.x - x, x - west.x) / STAIRS;
  return DECK * Math.min(1, Math.max(0, up));
}
