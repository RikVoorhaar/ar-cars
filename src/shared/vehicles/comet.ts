import type { VehicleDef } from './types.ts';

/** A small space racer with a face: bubble canopy, tall tail fin and oversized rear wheels. */
export const comet: VehicleDef = {
  id: 'comet',
  name: 'Comet',
  color: '#35c8c4',
  pageIndex: 10,
  body:
    'M30 98 Q16 98 15 84 C13 58 26 44 54 44 C78 44 88 50 104 51 L150 51 C190 51 215 56 215 76 ' +
    'L215 84 Q215 98 200 98 Z',
  windows: [],
  details: [
    // Glint on the canopy, stripe on the fin
    'M99 35 Q103 25 113 21',
    'M22 26 Q36 28 48 41',
    // Headlight, where the eye is, and tail pipe
    'M194 72 A8 8 0 1 0 210 72 A8 8 0 1 0 194 72 Z',
  ],
  accents: [
    // Tail and star of the comet
    {
      path:
        'M131 62 C114 62 98 60 86 52 C87 60 93 65 101 68 C95 70 90 70 84 69 C90 77 97 79 106 79 ' +
        'C102 83 97 85 91 86 C104 92 120 90 133 84 Z',
      color: '#fff0cc',
    },
    {
      path:
        'M137 56 L141.7 66.5 L153.2 67.7 L144.6 75.5 L147 86.8 L137 81 L127 86.8 L129.4 75.5 ' +
        'L120.8 67.7 L132.3 66.5 Z',
      color: '#ff9234',
    },
  ],
  props: [
    // Bubble canopy
    {
      path: 'M92 56 C88 32 100 14 122 14 C144 14 156 32 152 56 Z',
      shape: 'round',
      color: '#a9e4fa',
    },
    // Rounded tail fin
    {
      path: 'M24 52 L11 26 C4 12 14 8 26 11 C44 15 58 28 68 50 L62 53 Z',
      width: 11,
      color: '#ff9234',
    },
  ],
  face: { y: 73, radius: 10, z: 20 },
  wheels: [
    { x: 53, y: 87, radius: 26, width: 24, outset: 7 },
    { x: 178, y: 94, radius: 19, width: 18, outset: 2 },
  ],
  width: 82,
  worldLength: 2.1,
  sound: 'honk',
};
