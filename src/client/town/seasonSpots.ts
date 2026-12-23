/**
 * Free spots on the grass, `r` wide on each side, for what goes on in one season. Every season has
 * its own use for them, and nothing is planted here.
 */
export const SPOTS = {
  east: { x: 14.5, z: -17, r: 1.2 },
  fair: { x: -27.5, z: -5.5, r: 1.4 },
  quarter: { x: 40, z: 5.6, r: 1.3 },
  metro: { x: 41, z: -16.6, r: 1.4 },
  south: { x: 51, z: 15.8, r: 1.1 },
  football: { x: -18.5, z: 13.6, r: 0.9 },
  castle: { x: -29, z: -22.9, r: 1 },
  hill: { x: -29.8, z: 1.4, r: 1 },
  /** Beside the church with the onion domes. */
  yard: { x: 2.5, z: -29.4, r: 1.3 },
} as const;
