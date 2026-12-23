import type { VehicleDef } from './types.ts';

/** A small truck with an open bed at the back. */
export const pickup: VehicleDef = {
  id: 'pickup',
  name: 'Pickup',
  color: '#6fcf6a',
  pageIndex: 2,
  body:
    'M16 96 Q7 96 7 87 L7 53 Q7 46 14 46 L92 46 L92 22 Q92 8 106 8 L130 8 Q143 8 150 19 L167 45 ' +
    'C202 46 222 53 222 70 L222 86 Q222 96 212 96 Z',
  windows: [
    'M107 18 L129 18 Q136 18 140 24 L151 41 Q153 46 148 46 L107 46 Q103 46 103 42 L103 22 Q103 18 107 18 Z',
  ],
  details: [
    'M100 54 L100 82 Q100 90 108 90 L134 90 Q144 90 144 82 L144 54 Z',
    'M107 62 L118 62',
    // Side of the bed
    'M7 57 L92 57',
    'M92 46 L92 84',
    // Headlight, tail light and bumpers
    'M200 66 A6.5 6.5 0 1 0 213 66 A6.5 6.5 0 1 0 200 66 Z',
    'M7 63 L12 63 Q15 63 15 66 L15 73 Q15 76 12 76 L7 76',
    'M222 81 L203 81',
    'M7 83 L25 83',
  ],
  bed: { from: 15, to: 86, depth: 20 },
  wheels: [
    { x: 53, y: 91, radius: 22 },
    { x: 175, y: 91, radius: 22 },
  ],
  width: 92,
  worldLength: 2.3,
  sound: 'honk',
};
