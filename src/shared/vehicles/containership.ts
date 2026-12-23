import { roundedBox } from './railParts.ts';
import type { VehicleDef } from './types.ts';

const COLORS = ['#ff6257', '#2f8fe8', '#ffc93c', '#3dbb78', '#9b6be0', '#ff9f2e', '#28b8b0'];
/** [left, top] of each container; all of them are equally large. */
const STACK = [
  [66, 47],
  [96, 47],
  [126, 47],
  [66, 28],
  [96, 28],
  [126, 28],
  [81, 9],
] as const;

/** A long ship with a stack of boxes, each in a color of its own. */
export const containership: VehicleDef = {
  id: 'containership',
  name: 'Container ship',
  color: '#c23a4a',
  pageIndex: 23,
  boat: { waterline: 101, prow: { from: 160, width: 0.45 } },
  body:
    'M6 72 Q6 66 12 66 L164 66 C186 66 204 60 218 53 Q226 50 225 59 C222 80 212 96 198 105 ' +
    'Q191 109 182 109 L26 109 Q13 109 10 98 Z',
  windows: [],
  details: ['M9 79 L164 79 Q200 78 222 68', 'M172 86 L172 98 M166 92 a6 6 0 0 0 12 0'],
  accents: [
    { path: roundedBox(20, 20, 32, 31, 3), color: '#a9e4ff' },
    { path: roundedBox(37, 20, 53, 31, 3), color: '#a9e4ff' },
    { path: roundedBox(24, 42, 34, 52, 3), color: '#a9e4ff' },
    { path: roundedBox(40, 42, 50, 52, 3), color: '#a9e4ff' },
  ],
  props: [
    // The bridge at the back
    { path: roundedBox(14, 14, 58, 70, 4), width: 60, color: '#fff2d6' },
    { path: roundedBox(22, 3, 38, 16, 2), width: 20, color: '#2f8fe8' },
    ...STACK.map(([x, y], i) => ({
      path: roundedBox(x, y, x + 29, y + 19, 1.5),
      width: 62,
      color: COLORS[i]!,
      bevel: 1,
    })),
  ],
  face: { y: 70, radius: 10, z: 12.5 },
  wheels: [],
  width: 84,
  taper: -0.1,
  worldLength: 5,
  sound: 'toot',
  livery: true,
};
