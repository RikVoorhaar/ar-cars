import type { Object3D } from 'three';

/**
 * A built vehicle. `object` has its origin on the ground, centred between the axles and
 * across the width. +X is forward, +Y is up. Owners move `object`; the vehicle animates
 * only things inside it.
 * At night its lights go on by themselves, see nightLights.ts.
 *
 * Created by `createVehicle(def, drawing)` in ./createVehicle.ts, where drawing is a
 * TexImageSource (the 1024x512 flattened drawing) or null for a plain toy color.
 */
export interface Vehicle {
  readonly object: Object3D;
  /** Length along X in world units. */
  readonly length: number;
  /** Call once per frame. `distance` is how far it moved forward since the last call; spins the wheels. */
  update(dt: number, distance: number): void;
  /** Hop and squash. The sound is played elsewhere. */
  hop(): void;
  /** Another drawing on the same vehicle, which keeps doing what it was doing. */
  repaint(drawing: TexImageSource | null): void;
  dispose(): void;
}
