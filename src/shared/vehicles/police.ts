import type { VehicleDef } from './types.ts';

/** A police car with a light bar and a star on the door. */
export const police: VehicleDef = {
  id: 'police',
  name: 'Police car',
  color: '#3f7ff0',
  pageIndex: 5,
  body:
    'M18 98 Q8 98 8 88 L8 62 Q8 49 22 48 L38 47 L54 25 Q60 16 72 16 L128 16 Q140 16 148 25 L168 47 ' +
    'C202 49 222 54 222 72 L222 88 Q222 98 212 98 Z',
  windows: [
    'M74 26 L93 26 Q97 26 97 30 L97 44 Q97 48 93 48 L60 48 Q54 48 57 43 L66 30 Q69 26 74 26 Z',
    'M111 26 L127 26 Q134 26 138 31 L148 43 Q152 48 146 48 L111 48 Q107 48 107 44 L107 30 Q107 26 111 26 Z',
  ],
  details: [
    // Door
    'M84 56 L84 86 Q84 92 90 92 L136 92 Q142 92 142 86 L142 56 Z',
    // Stripe
    'M8 58 L84 58',
    'M142 58 L198 58',
    // Lights and bumpers
    'M201 67 A6.5 6.5 0 1 0 214 67 A6.5 6.5 0 1 0 201 67 Z',
    'M8 64 L13 64 Q16 64 16 67 L16 73 Q16 76 13 76 L8 76',
    'M222 83 L200 83',
    'M8 83 L28 83',
  ],
  accents: [
    {
      path:
        'M113 58 L117.4 67.9 L128.2 69.1 L120.1 76.3 L122.4 86.9 L113 81.5 L103.6 86.9 L105.9 76.3 ' +
        'L97.8 69.1 L108.6 67.9 Z',
      color: '#ffd24a',
    },
  ],
  props: [
    {
      path: 'M84 19 L84 10 Q84 4 90 4 L112 4 Q118 4 118 10 L118 19 Z',
      width: 27,
      z: [-16, 16],
      color: ['#2f8cff', '#ff4545'],
      lamp: true,
    },
  ],
  wheels: [
    { x: 55, y: 92, radius: 21 },
    { x: 173, y: 92, radius: 21 },
  ],
  width: 96,
  worldLength: 2.1,
  sound: 'siren',
};
