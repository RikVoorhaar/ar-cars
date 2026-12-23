import { PLAN } from './network.ts';

/** Finds the camera angle and zoom that show the whole town as large as possible. */
export interface Viewport {
  width: number;
  height: number;
  /** Safe area insets in CSS pixels. */
  inset: { top: number; right: number; bottom: number; left: number };
}
export interface Framing {
  /** Camera direction on the ground, radians from +x towards +z. */
  azimuth: number;
  elevation: number;
  /** CSS pixels per world unit. */
  scale: number;
  /** Where the middle of the town (the world origin) appears, in CSS pixels. */
  originX: number;
  originY: number;
}
export interface GroundPoint {
  x: number;
  y: number;
  z: number;
}

/** Keep clear for the big round scan button at the bottom centre. */
export const BUTTON = { radius: 62, fromBottom: 66 } as const;

const DEGREE = Math.PI / 180;
/** Allowed camera directions: past these, cars on the long or the short streets hide their drawing. */
const AZIMUTH = { from: 26 * DEGREE, to: 64 * DEGREE, steps: 19 };

/** Screen position relative to the world origin, in world units; y points down. */
export function project(
  p: GroundPoint,
  azimuth: number,
  elevation: number,
): { x: number; y: number } {
  return {
    x: p.x * Math.sin(azimuth) - p.z * Math.cos(azimuth),
    y:
      (p.x * Math.cos(azimuth) + p.z * Math.sin(azimuth)) * Math.sin(elevation) -
      p.y * Math.cos(elevation),
  };
}

/** Everything that has to stay on screen: streets, blocks, and the mouth of the tunnel. */
function townPoints(): GroundPoint[] {
  const edge = PLAN.roadHalfWidth + PLAN.sidewalk;
  const halfX = PLAN.halfX + edge;
  const halfZ = PLAN.halfZ + edge;
  const radius = PLAN.cornerRadius + edge;
  const points: GroundPoint[] = [];
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const x = Math.cos(a) * radius + Math.sign(Math.cos(a)) * (halfX - radius);
    const z = Math.sin(a) * radius + Math.sign(Math.sin(a)) * (halfZ - radius);
    points.push({ x, y: 0, z }, { x, y: 1, z });
  }
  // The straight sides and the inside, so that the button never covers part of the town.
  for (let x = -halfX + radius; x <= halfX - radius; x += 0.8) {
    for (const z of [-halfZ, halfZ, halfZ - 1, 0]) points.push({ x, y: 0, z });
  }
  points.push({ x: PLAN.tunnelX, y: 1.8, z: -1 }, { x: PLAN.tunnelX, y: 0, z: 1.5 });
  return points;
}
const POINTS = townPoints();

export function frameTown(view: Viewport): Framing {
  const portrait = view.height > view.width;
  const elevation = (portrait ? 46 : 38) * DEGREE;
  const margin = 6;
  const left = view.inset.left + margin;
  const right = view.width - view.inset.right - margin;
  const top = view.inset.top + margin;
  const bottom = view.height - margin;
  const button = { x: view.width / 2, y: view.height - view.inset.bottom - BUTTON.fromBottom };

  let best: Framing | null = null;
  for (let i = 0; i < AZIMUTH.steps; i++) {
    const azimuth = AZIMUTH.from + ((AZIMUTH.to - AZIMUTH.from) * i) / (AZIMUTH.steps - 1);
    const points = POINTS.map((p) => project(p, azimuth, elevation));
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const box = {
      x0: Math.min(...xs),
      x1: Math.max(...xs),
      y0: Math.min(...ys),
      y1: Math.max(...ys),
    };

    const place = (scale: number): Framing | null => {
      const slackX = right - left - (box.x1 - box.x0) * scale;
      const slackY = bottom - top - (box.y1 - box.y0) * scale;
      if (slackX < 0 || slackY < 0) return null;
      let found: Framing | null = null;
      let foundCost = Infinity;
      for (let u = 0; u <= 10; u++)
        for (let v = 0; v <= 10; v++) {
          // Prefer the middle of the free space above the button.
          const cost = Math.abs(u - 5) + Math.abs(v - 4);
          if (cost >= foundCost) continue;
          const originX = left + (slackX * u) / 10 - box.x0 * scale;
          const originY = top + (slackY * v) / 10 - box.y0 * scale;
          const clear = points.every(
            (p) =>
              Math.hypot(originX + p.x * scale - button.x, originY + p.y * scale - button.y) >
                BUTTON.radius &&
              (Math.abs(originX + p.x * scale - button.x) > BUTTON.radius ||
                originY + p.y * scale < button.y),
          );
          if (!clear) continue;
          found = { azimuth, elevation, scale, originX, originY };
          foundCost = cost;
        }
      return found;
    };
    let low = best?.scale ?? 1;
    let candidate = place(low * 1.002);
    if (!candidate) continue;
    let high = 400;
    while (high - low > 0.1) {
      const mid = (low + high) / 2;
      const placed = place(mid);
      if (placed) {
        candidate = placed;
        low = mid;
      } else high = mid;
    }
    best = candidate;
  }
  return (
    best ?? {
      azimuth: 45 * DEGREE,
      elevation,
      scale: Math.max(1, Math.min(view.width, view.height) / 30),
      originX: view.width / 2,
      originY: view.height / 2,
    }
  );
}
