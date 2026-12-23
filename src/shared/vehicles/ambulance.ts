import type { VehicleDef } from './types.ts';

/** An ambulance: a high box with a large cross behind a small cab. */
export const ambulance: VehicleDef = {
  id: 'ambulance',
  name: 'Ambulance',
  color: '#ffe04a',
  pageIndex: 6,
  body:
    'M16 98 Q7 98 7 89 L7 28 Q7 16 19 16 L139 16 Q150 16 151 28 L170 28 Q180 28 186 38 L197 57 ' +
    'Q222 59 222 76 L222 89 Q222 98 213 98 Z',
  windows: [
    'M159 37 L169 37 Q174 37 177 42 L184 53 Q186 58 181 58 L159 58 Q155 58 155 54 L155 41 Q155 37 159 37 Z',
  ],
  details: [
    // Box against cab, stripe
    'M147 30 L147 92',
    'M7 72 L28 72',
    'M80 84 L147 84',
    'M155 67 L165 67',
    // Lights and bumper
    'M203 75 A6 6 0 1 0 215 75 A6 6 0 1 0 203 75 Z',
    'M7 34 L12 34 Q15 34 15 37 L15 47 Q15 50 12 50 L7 50',
    'M222 87 L205 87',
  ],
  accents: [
    {
      path:
        'M82 29 L98 29 Q100 29 100 31 L100 44 L113 44 Q115 44 115 46 L115 60 Q115 62 113 62 L100 62 ' +
        'L100 75 Q100 77 98 77 L82 77 Q80 77 80 75 L80 62 L67 62 Q65 62 65 60 L65 46 Q65 44 67 44 ' +
        'L80 44 L80 31 Q80 29 82 29 Z',
      color: '#2f7de0',
    },
  ],
  props: [
    {
      path: 'M112 19 L112 10 Q112 5 117 5 L135 5 Q140 5 140 10 L140 19 Z',
      width: 22,
      z: [-18, 18],
      color: '#2f8cff',
      lamp: true,
    },
  ],
  wheels: [
    { x: 50, y: 93, radius: 20 },
    { x: 180, y: 93, radius: 20 },
  ],
  width: 82,
  taper: 0.06,
  worldLength: 2.6,
  sound: 'siren',
};
