import type { Vehicle } from '../vehicle/types.ts';

/** `createTown(canvas, callbacks)` in ./createTown.ts returns this. */
export interface Town {
  /** `entrance: true` makes the car drive in from the edge of town with some fanfare. */
  addCar(id: string, vehicle: Vehicle, options?: { entrance?: boolean }): void;
  /** Removes and disposes the vehicle. Unknown ids are ignored. */
  removeCar(id: string): void;
  /** Pause rendering, e.g. while the camera is open. */
  setPaused(paused: boolean): void;
  dispose(): void;
}
export interface TownCallbacks {
  onCarTap(id: string): void;
}
