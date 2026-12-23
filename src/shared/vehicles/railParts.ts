import { flattenPath } from '../outline.ts';
import type { PropDef } from './types.ts';

/** How far above the ground trains are coupled, in world units. */
export const COUPLING_HEIGHT = 0.3;

/** A pair of buffers at both ends. `left` and `right` are where the vehicle ends. */
export function buffers(left: number, right: number, y: number): PropDef {
  const stub = (end: number, inwards: 1 | -1) => {
    const x = (d: number) => end + inwards * d;
    return (
      `M${x(10)} ${y - 3.5} L${x(4)} ${y - 3.5} L${x(4)} ${y - 7} L${x(0)} ${y - 6} L${x(0)} ${y + 6} ` +
      `L${x(4)} ${y + 7} L${x(4)} ${y + 3.5} L${x(10)} ${y + 3.5} Z`
    );
  };
  return {
    path: `${stub(left, 1)} ${stub(right, -1)}`,
    shape: 'barrel',
    z: [-20, 20],
    color: '#8d93a3',
  };
}

export const roundedBox = (x: number, y: number, right: number, bottom: number, r = 4) =>
  `M${x + r} ${y} L${right - r} ${y} Q${right} ${y} ${right} ${y + r} L${right} ${bottom - r} ` +
  `Q${right} ${bottom} ${right - r} ${bottom} L${x + r} ${bottom} Q${x} ${bottom} ${x} ${bottom - r} ` +
  `L${x} ${y + r} Q${x} ${y} ${x + r} ${y} Z`;

/** The part of a body between two heights in front of `from`: a window up to the front edge. */
export function frontWindow(body: string, from: number, top: number, bottom: number): string {
  const edge = flattenPath(body, 1)[0]!.filter((p) => p.x > from && p.y >= top && p.y <= bottom);
  const path = edge.map((p) => `L${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  return (
    `M${from} ${bottom - 4} L${from} ${top + 4} Q${from} ${top} ${from + 4} ${top} ${path} ` +
    `L${from + 4} ${bottom} Q${from} ${bottom} ${from} ${bottom - 4} Z`
  );
}

/** Bellows at the flat back of a unit, where its twin is coupled. */
export function gangway(back: number, top: number, bottom: number, width: number): PropDef {
  return {
    path: `M${back} ${top} L${back + 12} ${top} L${back + 12} ${bottom} L${back} ${bottom} Z`,
    width,
    color: '#3f4350',
    bevel: 1,
    page: 'none',
  };
}
