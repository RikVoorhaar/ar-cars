import type { ClimateState } from '../../shared/climate.ts';
import type { RailRole } from '../../shared/vehicles/types.ts';
import type { Vehicle } from '../vehicle/types.ts';

/** `createTown(canvas, callbacks)` in ./createTown.ts returns this. */
export interface Town {
  /** `entrance: true` makes the car drive in from the edge of town with some fanfare. */
  addCar(id: string, vehicle: Vehicle, options?: { entrance?: boolean }): void;
  /** Puts a scanned train on the rails: one vehicle, or a front and a rear car for a 'unit'. */
  addTrain(id: string, cars: Vehicle[], rail: RailRole, options?: { entrance?: boolean }): void;
  /** Which wagons go in which train, from front to back; the others wait in the rail yard. */
  coupleTrains(plan: ReadonlyMap<string, readonly string[]>): void;
  /** Puts a boat in the port or out at sea. */
  addBoat(id: string, boat: Vehicle, options?: { entrance?: boolean }): void;
  /** Removes and disposes a car, a train or a boat. Unknown ids are ignored. */
  removeCar(id: string): void;
  /** Glide to something that drives here, and stay with it for a bit. */
  visit(id: string): void;
  /** Glide to an animal that is still hiding. */
  showCritter(): void;
  /** What the clock says; `offset` is how far the server's time is ahead of ours, in ms. */
  setClimate(state: ClimateState, offset: number): void;
  /** All cars, trains and boats go twice as fast for a while, in a cloud of confetti. */
  celebrate(seconds: number): void;
  /** Pause rendering, e.g. while the camera is open. */
  setPaused(paused: boolean): void;
  dispose(): void;
}
export interface TownCallbacks {
  onCarTap(id: string): void;
  /** A hidden animal was found; `kind` is an index into CRITTERS. */
  onCritter(kind: number): void;
}
