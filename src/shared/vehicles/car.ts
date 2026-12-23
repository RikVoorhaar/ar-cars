import type { VehicleDef } from './types.ts';

/** A round, bubbly family car. pageIndex must stay 0. */
export const car: VehicleDef = {
  id: 'car',
  name: 'Car',
  color: '#ff6b5e',
  pageIndex: 0,
  body:
    'M18 98 Q8 98 8 88 L8 62 Q8 47 23 45.5 L42 43 C52 19 66 6 90 6 L126 6 C150 6 163 23 173 43 ' +
    'C201 45 222 51 222 71 L222 88 Q222 98 212 98 Z',
  windows: [
    'M61 45 Q56 45 58 40 C64 25 75 16 90 16 L99 16 Q103 16 103 20 L103 41 Q103 45 99 45 Z',
    'M117 45 Q113 45 113 41 L113 20 Q113 16 117 16 L126 16 C141 16 150 26 157 40 Q159 45 154 45 Z',
  ],
  details: [
    // Door and handle
    'M108 52 L108 85 Q108 91 114 91 L135 91 Q141 91 141 85 L141 52 Z',
    'M115 61 L125 61',
    // Headlight and tail light
    'M200 65 A7 7 0 1 0 214 65 A7 7 0 1 0 200 65 Z',
    'M9.2 56 L14 56 Q18 56 18 60 L18 67 Q18 71 14 71 L8 71',
    // Bumpers
    'M222 82 L198.4 82',
    'M8 82 L31.6 82',
  ],
  wheels: [
    { x: 56, y: 91, radius: 22 },
    { x: 174, y: 91, radius: 22 },
  ],
  width: 96,
  worldLength: 2,
  sound: 'honk',
};
