import type { Object3D, Vector3 } from 'three';

/**
 * The contract between the city (streets, buildings, countryside) and the life in it (people,
 * animals, rides). World units: a regular car is 2 long, a person about 0.9 tall. +Y is up and
 * the ground is y = 0; the camera looks from the +X +Z side.
 */
export interface FlatPoint {
  x: number;
  z: number;
}

/** A rectangle that the city leaves empty (flat grass or paving) for something lively. */
export interface Site extends FlatPoint {
  /** Radians around Y. Unturned, the open front faces +Z and the width runs along X. */
  turn: number;
  width: number;
  depth: number;
  /** Height of the ground here. */
  y: number;
}

/** Minimum sizes, width x depth. The city may make them larger. */
export const SITE_SIZES = {
  playground: [6, 5],
  farm: [9, 7],
  fair: [8, 7],
  construction: [8, 6],
  square: [6, 6],
  football: [8, 5],
  helipad: [5, 5],
  pond: [7, 5],
} as const satisfies Record<string, readonly [number, number]>;
export type SiteId = keyof typeof SITE_SIZES;

export interface CityLayout {
  /** Everything worth looking at; the camera stays within this. */
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  sites: Record<SiteId, Site>;
  /**
   * Closed loops along the middle of the sidewalks, one around each block, so walkers never
   * need to cross a street. The last point connects to the first.
   */
  walkways: { points: FlatPoint[]; y: number }[];
  /** A closed track around the city that never crosses a street at the same level. */
  railway: { x: number; y: number; z: number }[];
  /** Where the train stops for a moment, as an index into `railway`. */
  station: number;
  /** Water that a boat can follow, end to end or closed. */
  river: { points: { x: number; y: number; z: number }[]; closed: boolean };
  /** Doors and windows of ordinary buildings, so that tapping a building can do something. */
  buildings: {
    x: number;
    z: number;
    width: number;
    depth: number;
    height: number;
    turn: number;
    kind: 'house' | 'shop' | 'tower' | 'station' | 'other';
  }[];
}

/** Something a finger can hit. */
export interface TapTarget {
  /** World position; may change from frame to frame. */
  position: Vector3;
  /** World units. The town adds a generous margin in screen pixels. */
  radius: number;
  /** Do the fun thing, including its sound. Safe to call many times in a row. */
  tap(): void;
}

/** What `createLife(layout, effects)` in ./life/createLife.ts returns. */
export interface Life {
  object: Object3D;
  update(dt: number): void;
  targets: readonly TapTarget[];
  dispose(): void;
}
