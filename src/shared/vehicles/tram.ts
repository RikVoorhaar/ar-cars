import { frontWindow, gangway, roundedBox } from './railParts.ts';
import type { VehicleDef } from './types.ts';

const BODY =
  'M9 105 Q6 105 6 102 L6 33 Q6 29 10 29 L186 29 Q204 29 211 46 Q225 78 225 92 L225 97 Q225 105 217 105 Z';
const DOORS = [56, 134];

/** The front of a low green tram with a pantograph. Its twin is coupled to the flat back. */
export const tram: VehicleDef = {
  id: 'tram',
  name: 'Tram',
  color: '#1fa05a',
  pageIndex: 17,
  rail: { role: 'unit', line: 'lightRail' },
  body: BODY,
  windows: [
    roundedBox(13, 42, 50, 74),
    roundedBox(92, 42, 128, 74),
    frontWindow(BODY, 172, 40, 80),
  ],
  details: DOORS.map((x) => `M${x + 15} 38 L${x + 15} 101`),
  accents: DOORS.flatMap((x) => [
    { path: roundedBox(x, 38, x + 30, 101, 3), color: '#ffffff' },
    { path: roundedBox(x + 4, 44, x + 26, 80, 4), color: '#38434f' },
  ]),
  props: [
    { path: roundedBox(16, 21, 70, 34, 3), width: 48, color: '#ffffff' },
    { path: roundedBox(132, 21, 178, 34, 3), width: 48, color: '#ffffff' },
    // Pantograph: a folded arm that holds up a wide bar
    { path: 'M88 24 L122 24 L122 32 L88 32 Z', width: 30, color: '#8d93a3', bevel: 1 },
    {
      path: 'M112 25 L88 15.5 Q86 14 88 12.5 L104 5 L106.5 8.5 L95 14 L117 23 L115 26 Z',
      width: 5,
      color: '#4b5060',
      bevel: 0,
    },
    { path: roundedBox(98, 2, 112, 7, 2), width: 46, color: '#e2453b', bevel: 1 },
    gangway(2, 38, 98, 52),
  ],
  wheels: [32, 188].map((x) => ({ x, y: 102, radius: 10, width: 8, outset: -4 })),
  wheelColor: '#c9ced8',
  width: 72,
  taper: 0.06,
  worldLength: 3,
  sound: 'bell',
  livery: true,
  darkGlass: true,
  wrapGlass: true,
};
