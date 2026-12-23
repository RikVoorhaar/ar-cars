import type { FlatPoint } from './layoutTypes.ts';

/** Where the camera looks: pure maths, no Three.js and no events. */
const DEGREE = Math.PI / 180;
/** Camera direction on the ground, from +x towards +z, and above the horizon. */
export const AZIMUTH = 45 * DEGREE;
export const ELEVATION = 40 * DEGREE;

/** CSS pixels per world unit. A car is 2 units long. */
const CLOSEST = 110;
/** Any smaller and cars are specks, so on a phone the whole city takes some panning. */
const FARTHEST = 8;
/** How far the edge of the city may be dragged into the screen, as a part of the screen. */
const OVERSHOOT = 0.25;

export interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}
interface Flat {
  /** World units along the screen, x right and y down. */
  x: number;
  y: number;
}

/** Position on an endless screen, in world units, of a point in the world. */
export function project(x: number, y: number, z: number): Flat {
  return {
    x: x * Math.sin(AZIMUTH) - z * Math.cos(AZIMUTH),
    y:
      (x * Math.cos(AZIMUTH) + z * Math.sin(AZIMUTH)) * Math.sin(ELEVATION) -
      y * Math.cos(ELEVATION),
  };
}

/** The point on the ground that `project` puts here. */
export function unproject(p: Flat): FlatPoint {
  const depth = p.y / Math.sin(ELEVATION);
  return {
    x: p.x * Math.sin(AZIMUTH) + depth * Math.cos(AZIMUTH),
    z: -p.x * Math.cos(AZIMUTH) + depth * Math.sin(AZIMUTH),
  };
}

export class View {
  width = 1;
  height = 1;
  scale = 0;
  /** What is in the middle of the screen, in projected world units. */
  private centre: Flat;
  private readonly box: { x0: number; x1: number; y0: number; y1: number };

  /** The city, and possibly a neighborhood outside of it. */
  constructor(bounds: Bounds, annex: Bounds = bounds) {
    const corners = [bounds, annex].flatMap(({ minX, maxX, minZ, maxZ }) => [
      project(minX, 0, minZ),
      project(maxX, 0, minZ),
      project(maxX, 0, maxZ),
      project(minX, 0, maxZ),
    ]);
    this.box = {
      x0: Math.min(...corners.map((c) => c.x)),
      x1: Math.max(...corners.map((c) => c.x)),
      y0: Math.min(...corners.map((c) => c.y)),
      y1: Math.max(...corners.map((c) => c.y)),
    };
    this.centre = {
      x: (this.box.x0 + this.box.x1) / 2,
      y: (this.box.y0 + this.box.y1) / 2,
    };
  }

  /** The whole city just fits, or as much of it as is still fun to look at. */
  get smallestScale(): number {
    const { x0, x1, y0, y1 } = this.box;
    return Math.max(FARTHEST, Math.min(this.width / (x1 - x0), this.height / (y1 - y0), CLOSEST));
  }

  /** A good size to watch cars and still see a good part of the city. */
  get comfortableScale(): number {
    const shortest = Math.min(this.width, this.height);
    return Math.max(this.smallestScale, Math.min(40, 17 + shortest / 40));
  }

  resize(width: number, height: number): void {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    if (this.scale === 0) this.scale = this.comfortableScale;
    this.clamp();
  }

  get target(): FlatPoint {
    return unproject(this.centre);
  }

  lookAt(point: FlatPoint): void {
    this.centre = project(point.x, 0, point.z);
    this.clamp();
  }

  /** Move the world by this many CSS pixels, along with the finger. */
  pan(dx: number, dy: number): void {
    this.centre.x -= dx / this.scale;
    this.centre.y -= dy / this.scale;
    this.clamp();
  }

  /** Zoom while the world under this point of the screen stays where it is. */
  zoom(factor: number, x: number, y: number): void {
    const before = this.toWorld(x, y);
    this.scale = Math.min(CLOSEST, Math.max(this.smallestScale, this.scale * factor));
    const after = this.toWorld(x, y);
    this.centre.x += before.x - after.x;
    this.centre.y += before.y - after.y;
    this.clamp();
  }

  /** CSS pixels on the canvas. */
  toScreen(x: number, y: number, z: number): Flat {
    const p = project(x, y, z);
    return {
      x: this.width / 2 + (p.x - this.centre.x) * this.scale,
      y: this.height / 2 + (p.y - this.centre.y) * this.scale,
    };
  }

  /** The ground under a point on the canvas. */
  groundAt(x: number, y: number): FlatPoint {
    return unproject(this.toWorld(x, y));
  }

  private toWorld(x: number, y: number): Flat {
    return {
      x: this.centre.x + (x - this.width / 2) / this.scale,
      y: this.centre.y + (y - this.height / 2) / this.scale,
    };
  }

  private clamp(): void {
    this.scale = Math.min(CLOSEST, Math.max(this.smallestScale, this.scale));
    const { x0, x1, y0, y1 } = this.box;
    this.centre.x = within(this.centre.x, x0, x1, this.width / this.scale);
    this.centre.y = within(this.centre.y, y0, y1, this.height / this.scale);
  }
}

/** Keeps the middle of a window of this size over the range from a to b. */
function within(middle: number, a: number, b: number, size: number): number {
  const spare = b - a - size;
  if (spare <= 0) return (a + b) / 2;
  // The overshoot shrinks to nothing as the range starts to fit, so zooming out never jumps.
  const margin = size / 2 - Math.min(size * OVERSHOOT, spare);
  return Math.min(b - margin, Math.max(a + margin, middle));
}
