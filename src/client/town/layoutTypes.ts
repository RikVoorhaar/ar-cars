import type { Object3D, Vector3 } from 'three';
import type { RailRole } from '../../shared/vehicles/types.ts';
import type { Vehicle } from '../vehicle/types.ts';
import type { RaceTown } from './race.ts';
import type { FarmTown } from './farmland.ts';
import type { SiteTown } from './site.ts';
import type { SpookyTown } from './spooky.ts';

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
  /** Its enclosures, paths, fences and gate are all built by the life in the city. */
  zoo: [24, 17],
  /** Lies along X; the sidings are in `CityLayout.railYard`. */
  railYard: [22, 11.5],
} as const satisfies Record<string, readonly [number, number]>;
export type SiteId = keyof typeof SITE_SIZES;

export interface SolidPoint extends FlatPoint {
  y: number;
}

/** A closed line for trains. `y` is the top of the ground or viaduct that the track lies on. */
export interface RailLine {
  points: SolidPoint[];
  /** Indices into `points`: where the middle of a train stops. */
  stations: number[];
  /** Index ranges [from, to] that are out of sight in a tunnel; may wrap around the end. */
  tunnels: [number, number][];
}
export type RailLineId = 'sTrain' | 'metro' | 'lightRail';

/** Where trains cross a street at the same level. */
export interface Crossing {
  id: number;
  /** Middle of the crossing, on the track. */
  x: number;
  z: number;
  /** Radians around Y; unturned, the track runs along X and the street along Z. */
  turn: number;
  /** Index into `rails.lightRail.points`. */
  index: number;
  /** Width of the street, without sidewalks. */
  roadWidth: number;
  /** How far the tracks reach along the street, from the middle. */
  half: number;
}
/** A crossing of several tracks, which belong to different lines. */
export interface WideCrossing extends Omit<Crossing, 'index'> {
  /** Where each line crosses the middle of the street. */
  on: { railway: FlatPoint; sTrain: FlatPoint };
}

/** Lets trains stop the traffic. Implemented by Traffic. */
export interface CrossingControl {
  /** Cars stop before a closed crossing; cars already on it drive off. */
  setCrossingClosed(id: number, closed: boolean): void;
  /** Whether any part of a car is still on the crossing. */
  isCrossingOccupied(id: number): boolean;
}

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
  /**
   * More lines. The metro runs on a viaduct (deck about 3.2 up, clear of all vehicles) and dives
   * into a tunnel for part of its round. The S-train is at ground level and only crosses the
   * railway, on both sides of the racing area. The light rail runs beside and across the streets.
   */
  rails: Record<RailLineId, RailLine>;
  crossings: Crossing[];
  /** On the way to the construction site, across the railway and the S-train; null leaves it out. */
  overpasses: WideCrossing[];
  /**
   * Sidings that leave the railway and join it again further on. Trains rest between the distances
   * `from` and `to` along each of them, on the railYard site.
   */
  railYard: { sidings: { points: SolidPoint[]; from: number; to: number }[] };
  /**
   * The sea. Boats roam in a part of it, and moor along the quay with their bows to the sea.
   */
  port: {
    level: number;
    /** Where the sterns of moored boats are, and where the jetties end. */
    quay: number;
    jetty: number;
    berths: FlatPoint[];
    /** Boats turn around at this x before they moor. */
    gate: number;
    roam: { minX: number; maxX: number; minZ: number; maxZ: number };
    /** Boats keep out of these. */
    rocks: (FlatPoint & { r: number })[];
    island: FlatPoint;
  };
  /** The other half of the zoo, across the railways and reached by bridges; null leaves it out. */
  zooWest: Site | null;
  /** The Halloween neighborhood, a small world of its own; null leaves it out. */
  spooky: SpookyTown | null;
  /** The racing area behind the harbor, which the railway runs through; null leaves it out. */
  race: RaceTown | null;
  /** The construction site beside it; null leaves it out. */
  site: SiteTown | null;
  /** The farm in the south, across the same railways; null leaves it out. */
  farmland: FarmTown | null;
  /**
   * Many small places all over the city where a butterfly can sit, in plain view of the camera
   * but not obvious: on roofs, walls, trees, benches, flower beds, bridges.
   */
  perches: SolidPoint[];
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
    kind: 'house' | 'shop' | 'tower' | 'station' | 'church' | 'orthodox' | 'other';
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
  /** The camera travels along after a tap, until someone drags. For trains and other travellers. */
  follow?: boolean;
  /** It is not there now: out of season, or inside for the night. */
  off?: boolean;
}

/** Trains that were scanned from drawings. Their models are built by `createVehicle`. */
export interface GuestTrains {
  /**
   * `cars` holds one vehicle, or two for a 'unit' (the second one is the rear car, to be turned
   * around). With `entrance` it arrives out of a tunnel or the rail yard with some fanfare.
   * `onTap` plays its sound; hopping is up to the implementation.
   */
  add(
    id: string,
    cars: Vehicle[],
    rail: RailRole,
    options: { entrance: boolean; onTap: () => void },
  ): void;
  /** Takes it off the rails and disposes its vehicles. Unknown ids are ignored. */
  remove(id: string): void;
  /**
   * Which wagons go in which train, from front to back, by the id of what pulls them. Wagons that
   * are not in it wait in the rail yard. Ids that are not here yet may be in it.
   */
  couple(plan: ReadonlyMap<string, readonly string[]>): void;
  /** Where it is now, for the camera; null for unknown ids. The same vector may be reused. */
  locate(id: string): Vector3 | null;
}

/** Boats that sail the sea and moor in the port. */
export interface Boats {
  /**
   * With `entrance` it appears in the port with some fanfare, and sets sail. `onTap` plays its
   * sound; the rest of the fun is up to the implementation.
   */
  add(id: string, boat: Vehicle, options: { entrance: boolean; onTap: () => void }): void;
  /** Takes it out of the water and disposes it. Unknown ids are ignored. */
  remove(id: string): void;
  /** Where it is now, for the camera; null for unknown ids. The same vector may be reused. */
  locate(id: string): Vector3 | null;
}

/** What `createLife(layout, effects)` in ./life/createLife.ts returns. */
export interface Life {
  object: Object3D;
  update(dt: number): void;
  /** Live: grows and shrinks as scanned trains come and go. */
  targets: readonly TapTarget[];
  trains: GuestTrains;
  boats: Boats;
  /**
   * A tap on the ground in winter: builds a snowman piece by piece, and plays its sound. A new one
   * is only started with `start`. False if there is no room, or no winter.
   */
  snow(x: number, z: number, start: boolean): boolean;
  /** Trains and boats go twice as fast for this many seconds. */
  rush(seconds: number): void;
  dispose(): void;
}
