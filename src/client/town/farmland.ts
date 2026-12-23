import type { FlatPoint } from './layoutTypes.ts';
import { FARM_ROAD } from './plan.ts';
import type { Bounds } from './view.ts';

/**
 * The farm in the south, between the river and the sea. Its streets are a ring with one more street
 * across the middle, with two fields on each side of that. The yard with its barns lies in the
 * west, and the machines have a shed in the north.
 */
interface Plot extends FlatPoint {
  width: number;
  depth: number;
}
export type Crop = 'wheat' | 'corn' | 'tulips' | 'pumpkins';
export interface FieldPlan extends Plot {
  crop: Crop;
}

/** What is sown, without the strip around it where machines turn. */
const field = (crop: Crop, x: number, z: number): FieldPlan => ({
  crop,
  x,
  z,
  width: 7.8,
  depth: 7,
});

export const FARM = {
  bounds: { minX: 16.6, maxX: 60, minZ: 28.7, maxZ: 60 } as Bounds,
  /** The sign over the way in. */
  gate: { x: FARM_ROAD.x, z: 29 },
  fields: [
    field('wheat', 33.2, 40.8),
    field('corn', 33.2, 49.8),
    field('tulips', 48.2, 40.8),
    field('pumpkins', 48.2, 49.8),
  ],
  house: { x: 20.2, z: 30.9, width: 3.6, depth: 2.4 } satisfies Plot,
  /** Open in front, so that the cows can be seen in winter. */
  barn: { x: 20.2, z: 37, width: 5.8, depth: 3.4 } satisfies Plot,
  silos: { x: 17.7, z: 33.7 },
  /** With a fence around it. */
  meadow: { x: 20.4, z: 50.6, width: 6.2, depth: 14 } satisfies Plot,
  coop: { x: 22.4, z: 40.6 },
  shed: { x: 34, z: 30.1, width: 8.4, depth: 2.4 } satisfies Plot,
  pump: { x: 40.4, z: 30.2 },
  stall: { x: 44, z: 30.2 },
  hives: { x: 48.4, z: 30 },
  orchard: { x: 54, z: 30.3, width: 7, depth: 2 } satisfies Plot,
} as const;
export type FarmTown = typeof FARM;

export function isInFarm(x: number, z: number, margin = 0): boolean {
  const { minX, maxX, minZ, maxZ } = FARM.bounds;
  return x > minX - margin && x < maxX + margin && z > minZ - margin && z < maxZ + margin;
}
