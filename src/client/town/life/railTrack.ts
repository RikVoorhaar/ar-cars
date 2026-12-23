import * as THREE from 'three';
import type { RailLine } from '../layoutTypes.ts';
import { sculpt, type Sculpt } from './sculpt.ts';
import { newSpot, type Track } from './track.ts';

/** Top of the rails above the ground. */
export const RAIL_TOP = 0.16;

export interface TrackLook {
  sleeper?: number;
  /** The gravel; null on a viaduct, which has its own floor. */
  bed?: number | null;
  /** A smooth floor between the rails here instead of sleepers, for streets. */
  flush?: (s: number) => boolean;
  /** Nothing to see here: in a tunnel. */
  hidden?: (s: number) => boolean;
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Distances along the track where its tunnels start and end. */
export function tunnelRanges(track: Track, line: RailLine): [number, number][] {
  return line.tunnels.flatMap(([a, b]): [number, number][] => {
    const from = line.points[a];
    const to = line.points[b];
    return from && to ? [[track.nearest(from.x, from.z), track.nearest(to.x, to.z)]] : [];
  });
}

/** Whether everything between these two distances lies in one tunnel. */
export function isInside(
  ranges: readonly (readonly [number, number])[],
  round: number,
  from: number,
  to = from,
): boolean {
  for (let i = 0; i < ranges.length; i++) {
    const [a, b] = ranges[i]!;
    if (mod(from - a, round) + to - from <= mod(b - a, round)) return true;
  }
  return false;
}

/** Gravel, sleepers and two rails. */
/** Whether a place on a track is on one of these streets, or within `margin` of it. */
export function onStreet(
  track: Track,
  streets: readonly { x: number; z: number; roadWidth: number }[],
  margin = 0.6,
): (s: number) => boolean {
  const spot = newSpot();
  return (s) => {
    track.sample(s, spot);
    return streets.some((c) => Math.hypot(spot.x - c.x, spot.z - c.z) < c.roadWidth / 2 + margin);
  };
}

export function trackShape(track: Track, look: TrackLook = {}): Sculpt {
  const { sleeper = 0x9a6b47, bed = 0xd8c9b0, flush = () => false, hidden = () => false } = look;
  const s = sculpt();
  const spot = newSpot();
  const ahead = newSpot();
  const { length } = track;
  const sleepers = Math.max(1, Math.round(length / 0.62));
  for (let i = 0; i < sleepers; i++) {
    const at = ((i + 0.5) / sleepers) * length;
    if (hidden(at) || flush(at)) continue;
    track.sample(at, spot);
    s.add(
      new THREE.PlaneGeometry(1.05, 0.2).rotateX(-Math.PI / 2),
      sleeper,
      spot.x,
      spot.y + 0.09,
      spot.z,
      [0, Math.atan2(spot.tx, spot.tz), 0],
    );
  }

  // Straight stretches need few points; curves and the feet of slopes more.
  const EVERY = 0.25;
  const knots: { at: number; hide: boolean; flat: boolean }[] = [];
  let heading = 0;
  let slope = 0;
  const n = Math.ceil(length / EVERY);
  for (let i = 0; i <= n; i++) {
    // The very end of a closed track would wrap around to its start, which is the same place.
    const at = (i / n) * length;
    track.sample(at, spot);
    track.sample(at + EVERY, ahead);
    const h = Math.atan2(spot.tx, spot.tz);
    const g = (ahead.y - spot.y) / EVERY;
    const hide = hidden(at);
    const flat = flush(at);
    const last = knots[knots.length - 1];
    const turned = Math.abs(Math.atan2(Math.sin(h - heading), Math.cos(h - heading)));
    if (
      last &&
      i < n &&
      turned < 0.09 &&
      Math.abs(g - slope) < 0.02 &&
      at - last.at < 9 &&
      last.hide === hide &&
      last.flat === flat
    )
      continue;
    knots.push({ at, hide, flat });
    heading = h;
    slope = g;
  }

  /** A band along the track; `profile` holds [sideways, up] pairs. */
  const band = (
    profile: readonly (readonly [number, number])[],
    color: number,
    shows: (knot: (typeof knots)[number]) => boolean,
  ) => {
    const positions: number[] = [];
    const index: number[] = [];
    for (const { at } of knots) {
      track.sample(at, spot);
      for (const [side, up] of profile)
        positions.push(spot.x - spot.tz * side, spot.y + up, spot.z + spot.tx * side);
    }
    const m = profile.length;
    for (let i = 0; i < knots.length - 1; i++)
      for (let k = 0; k < m - 1 && shows(knots[i]!); k++) {
        const a = i * m + k;
        index.push(a, a + 1, a + m, a + 1, a + m + 1, a + m);
      }
    if (index.length === 0) return;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    s.add(geometry, color);
  };
  const across = (wide: number, narrow: number, low: number, high: number) =>
    [
      [wide, low],
      [narrow, high],
      [-narrow, high],
      [-wide, low],
    ] as const;
  if (bed !== null) band(across(0.78, 0.62, 0, 0.05), bed, (k) => !k.hide && !k.flat);
  band(across(0.62, 0.55, 0.02, 0.1), 0xa9a6b3, (k) => !k.hide && k.flat);
  for (const side of [-0.33, 0.33])
    band(
      [
        [side + 0.035, 0.08],
        [side + 0.035, RAIL_TOP],
        [side - 0.035, RAIL_TOP],
        [side - 0.035, 0.08],
      ],
      0x9aa5b8,
      (k) => !k.hide,
    );
  return s;
}
