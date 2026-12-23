import { frontWindow, gangway, roundedBox } from './railParts.ts';
import type { VehicleDef } from './types.ts';

const BODY =
  'M9 102 Q6 102 6 99 L6 12 Q6 8 10 8 L180 8 Q204 8 212 28 Q225 62 225 84 L225 92 Q225 102 215 102 Z';

/** The front of a metro without a driver: everybody can look out of the big round window. */
export const metrotrain: VehicleDef = {
  id: 'metrotrain',
  name: 'Metro',
  color: '#e3e8ee',
  pageIndex: 16,
  rail: { role: 'unit', line: 'metro' },
  body: BODY,
  windows: [
    roundedBox(14, 26, 58, 62, 9),
    roundedBox(112, 26, 152, 62, 9),
    frontWindow(BODY, 164, 19, 74),
  ],
  details: ['M85 20 L85 96'],
  accents: [
    { path: roundedBox(65, 20, 105, 96, 4), color: '#b4bdc9' },
    { path: roundedBox(70, 27, 82, 66, 5), color: '#38434f' },
    { path: roundedBox(88, 27, 100, 66, 5), color: '#38434f' },
  ],
  props: [gangway(2, 22, 94, 58)],
  wheels: [34, 184].map((x) => ({ x, y: 101, radius: 11, width: 9, outset: -5 })),
  wheelColor: '#c9ced8',
  width: 80,
  taper: 0.08,
  worldLength: 2.6,
  sound: 'metro',
  livery: true,
  darkGlass: true,
  wrapGlass: true,
};
