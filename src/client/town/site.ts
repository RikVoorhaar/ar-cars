import type { FlatPoint } from './layoutTypes.ts';
import { OVERPASS } from './plan.ts';
import type { Bounds } from './view.ts';

/**
 * The construction site in the north, east of the racing area. A street with a level crossing leads
 * to it, across the railway and the S-train. Its streets are part of the street plan: a ring with
 * one more street across its middle, so there are two plots inside.
 */
interface Plot extends FlatPoint {
  width: number;
  depth: number;
}

export const SITE = {
  bounds: { minX: 15, maxX: 57, minZ: -84, maxZ: -50 } as Bounds,
  /** The sign over the way in. */
  gate: { x: OVERPASS.x, z: -51.4 },
  /** Inside the ring, within the sidewalks. */
  pit: { x: 28.5, z: -66, width: 10.9, depth: 15.9 } satisfies Plot,
  yard: { x: 43, z: -66, width: 9.9, depth: 15.9 } satisfies Plot,

  /** A dump truck backs up from the digger (`to`) to where it empties its bed (`from`). */
  haul: { x: 25.1, from: -69.6, to: -64.6 },
  digger: { x: 27.75, z: -64.6 },
  pile: { x: 30.6, z: -64.9 },
  heap: { x: 25.1, z: -72.4 },
  /** The bulldozer goes back and forth along x. */
  dozer: { z: -60.2, from: 25, to: 30.9 },

  /** The house that is being built, and the tower crane beside it. */
  house: { x: 43.6, z: -70.6, width: 4.4, depth: 3 } satisfies Plot,
  crane: { x: 39.7, z: -71.8 },
  pipes: { x: 40.4, z: -66.4 },
  /** Along x, with pipes in it. */
  trench: { x: 43.4, z: -63.7, width: 7.4, depth: 1 } satisfies Plot,
  trencher: { x: 46.2, z: -65.8 },
  /** Fresh asphalt that gets rolled flat, along x and along z. */
  rollers: [
    { x: 43, z: -60.4, width: 9, depth: 1.7 },
    { x: 54.4, z: -67, width: 1.7, depth: 11 },
  ] satisfies Plot[],

  /** In the north, with their fronts to the camera. */
  organ: { x: 20.4, z: -81.2 },
  plant: { x: 27, z: -81.2, width: 3.4, depth: 2.4 } satisfies Plot,
  bays: { x: 34.6, z: -81.6, width: 7, depth: 2.4 } satisfies Plot,
  huts: { x: 43.4, z: -81.6, width: 4.4, depth: 1.8 } satisfies Plot,
  toilets: { x: 48.4, z: -81.4 },
  bins: { x: 53.6, z: -81.2 },
} as const;

export function isInSite(x: number, z: number, margin = 0): boolean {
  const { minX, maxX, minZ, maxZ } = SITE.bounds;
  return x > minX - margin && x < maxX + margin && z > minZ - margin && z < maxZ + margin;
}
export type SiteTown = typeof SITE;
