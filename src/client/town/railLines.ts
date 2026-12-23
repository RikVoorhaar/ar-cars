import type { FlatPoint, SolidPoint } from './layoutTypes.ts';
import { trace } from './path.ts';
import { roundedRoute } from './plan.ts';

/** Helpers to lay tracks, for trains and boats. */
export type Corner = FlatPoint & { r?: number };
export const SPACING = 0.5;

/** Evenly spaced points along a closed line with rounded corners. It starts halfway a straight. */
export function closedLine(start: FlatPoint, corners: readonly Corner[]): FlatPoint[] {
  const { start: from, heading, pieces } = roundedRoute([start, ...corners, start], 0, 0);
  // The last point is the first one again.
  return evenly(trace(from, heading, pieces)).slice(0, -1);
}

/** The same line with its points at about `SPACING`. */
export function evenly(line: readonly FlatPoint[]): FlatPoint[] {
  const at = [0];
  for (let i = 1; i < line.length; i++)
    at.push(at[i - 1]! + Math.hypot(line[i]!.x - line[i - 1]!.x, line[i]!.z - line[i - 1]!.z));
  const length = at.at(-1)!;
  const n = Math.round(length / SPACING);
  let k = 0;
  return Array.from({ length: n + 1 }, (_, i) => {
    const s = (i / n) * length;
    while (k < line.length - 2 && at[k + 1]! < s) k++;
    const t = (s - at[k]!) / (at[k + 1]! - at[k]!);
    const [a, b] = [line[k]!, line[k + 1]!];
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
  });
}

export const nearest = (points: readonly FlatPoint[], x: number, z: number) =>
  points.reduce(
    (best, p, i) =>
      Math.hypot(p.x - x, p.z - z) < Math.hypot(points[best]!.x - x, points[best]!.z - z)
        ? i
        : best,
    0,
  );

export const level = (points: readonly FlatPoint[], y: number): SolidPoint[] =>
  points.map(({ x, z }) => ({ x, y, z }));
