import { frontWindow, gangway, roundedBox } from './railParts.ts';
import type { VehicleDef } from './types.ts';

const BODY =
  'M9 102 Q6 102 6 99 L6 18 Q6 14 10 14 L172 14 Q199 14 211 36 Q225 60 225 82 L225 93 Q225 102 216 102 Z';
const DOORS = [58, 134];

/** The front of a round red city train. Its twin is coupled to the flat back. */
export const redtrain: VehicleDef = {
  id: 'redtrain',
  name: 'Red train',
  color: '#e3202c',
  pageIndex: 15,
  rail: { role: 'unit', line: 'sTrain' },
  body: BODY,
  windows: [
    roundedBox(13, 32, 52, 64),
    roundedBox(94, 32, 128, 64),
    frontWindow(BODY, 174, 32, 68),
  ],
  details: DOORS.map((x) => `M${x + 15} 27 L${x + 15} 96`),
  accents: DOORS.flatMap((x) => [
    { path: roundedBox(x, 27, x + 30, 96, 3), color: '#fff0e2' },
    { path: roundedBox(x + 4, 33, x + 26, 64, 4), color: '#38434f' },
  ]),
  props: [
    { path: roundedBox(40, 8, 130, 20, 3), width: 44, color: '#c9ced8' },
    gangway(2, 26, 94, 52),
  ],
  wheels: [32, 186].map((x) => ({ x, y: 101, radius: 11, width: 8, outset: -4 })),
  wheelColor: '#c9ced8',
  width: 72,
  taper: 0.06,
  worldLength: 3,
  sound: 'horn',
  livery: true,
  darkGlass: true,
  wrapGlass: true,
};
