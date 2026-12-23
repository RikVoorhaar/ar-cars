import { roundedBox } from './railParts.ts';
import type { VehicleDef } from './types.ts';

/** A small boat under two big sails, with plenty to color. */
export const sailboat: VehicleDef = {
  id: 'sailboat',
  name: 'Sailboat',
  color: '#2f8fe8',
  pageIndex: 18,
  boat: { waterline: 101, prow: { from: 128, width: 0.42 } },
  body:
    'M16 76 Q14 72 19 72 L128 72 C160 72 186 70 212 65 Q219 64 218 71 C214 88 198 102 180 107 ' +
    'Q174 109 166 109 L46 109 Q30 109 25 99 Z',
  windows: [],
  details: ['M22 86 L128 86 Q170 86 210 79'],
  accents: [{ path: 'M66 90 a7 7 0 1 0 14 0 a7 7 0 1 0 -14 0 Z', color: '#ffd23f' }],
  props: [
    { path: roundedBox(114, 3, 119, 76, 2), shape: 'round', color: '#b9814e' },
    { path: 'M111 10 L111 60 L26 60 Q70 46 111 10 Z', width: 5, color: '#ff6257', bevel: 1.5 },
    { path: 'M122 14 Q142 48 192 62 L122 62 Z', width: 5, color: '#ffd23f', bevel: 1.5 },
    // A bench and the rudder
    { path: roundedBox(40, 64, 84, 78, 3), width: 40, color: '#ffe3b0' },
  ],
  face: { y: 77, radius: 9.5, z: 11 },
  wheels: [],
  width: 72,
  taper: -0.12,
  worldLength: 3.5,
  sound: 'bell',
  livery: true,
};
