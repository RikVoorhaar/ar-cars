import { buffers, roundedBox } from './railParts.ts';
import type { VehicleDef } from './types.ts';

/** A passenger carriage with big windows to draw people in. */
export const carriage: VehicleDef = {
  id: 'carriage',
  name: 'Train carriage',
  color: '#21968c',
  pageIndex: 13,
  rail: { role: 'wagon', line: 'railway' },
  body: roundedBox(11, 20, 219, 87, 5),
  windows: [21, 71, 121, 171].map((x) => roundedBox(x, 28, x + 38, 60, 6)),
  details: [],
  accents: [{ path: 'M11 67 L219 67 L219 75 L11 75 Z', color: '#ffc93c' }],
  props: [
    {
      path: 'M22 7 L208 7 Q224 8 224 18 Q224 22 220 22 L10 22 Q6 22 6 18 Q6 8 22 7 Z',
      width: 70,
      color: '#ffe3a8',
      bevel: 5,
    },
    {
      path: 'M16 80 L214 80 L214 92 L16 92 Z',
      width: 46,
      color: '#3f4350',
      bevel: 0,
      page: 'none',
    },
    buffers(4, 226, 83.3),
  ],
  wheels: [52, 178].map((x) => ({ x, y: 97, radius: 14, width: 7, outset: 2 })),
  arches: false,
  wheelColor: '#e2453b',
  width: 64,
  taper: 0,
  worldLength: 2.4,
  sound: 'whistle',
  livery: true,
};
