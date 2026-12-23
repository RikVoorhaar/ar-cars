import type { VehicleDef } from './types.ts';

const pane = (left: number, right: number, bottom: number) =>
  `M${left + 3} 26 L${right - 3} 26 Q${right} 26 ${right} 29 L${right} ${bottom - 3} ` +
  `Q${right} ${bottom} ${right - 3} ${bottom} L${left + 3} ${bottom} Q${left} ${bottom} ${left} ${bottom - 3} ` +
  `L${left} 29 Q${left} 26 ${left + 3} 26 Z`;
/** Left edges of the two double doors. */
const DOORS = [84, 171];

/** A low electric city bus: yellow, with a band of dark glass, glass doors and red front corners. */
export const citybus: VehicleDef = {
  id: 'citybus',
  name: 'City bus',
  color: '#ffc20e',
  pageIndex: 11,
  body: 'M12 101 Q5 101 5 94 L5 25 Q5 16 14 16 L211 16 Q219 16 220 25 L223 68 L223 94 Q223 101 216 101 Z',
  windows: [
    pane(12, 80, 60),
    pane(117, 167, 60),
    ...DOORS.flatMap((x) => [pane(x + 2.5, x + 13.2, 93), pane(x + 15.8, x + 26.5, 93)]),
    'M207 26 L210 26 Q213 26 213.3 29 L215.3 62 Q215.5 66 212 66 L207 66 Q204.5 66 204.5 63 L204.5 29 Q204.5 26 207 26 Z',
  ],
  details: [
    // Between the panes
    'M46 26 L46 60',
    'M142 26 L142 60',
    // Door frames
    ...DOORS.map((x) => `M${x} 99 L${x} 24 L${x + 29} 24 L${x + 29} 99`),
  ],
  accents: [
    // Red corner around the front window
    {
      path:
        'M203 101 L203 66 L212 66 Q215.5 66 215.3 62 L213.3 29 Q213 26 210 26 L203 26 L203 16 L211 16 ' +
        'Q219 16 220 25 L223 68 L223 94 Q223 101 216 101 Z',
      color: '#d5301f',
      wrap: true,
    },
    { path: 'M208 80 A5.5 5.5 0 1 0 219 80 A5.5 5.5 0 1 0 208 80 Z', color: '#fff3b8' },
    { path: 'M5 66 L9 66 Q12 66 12 69 L12 79 Q12 82 9 82 L5 82 Z', color: '#f0483e' },
  ],
  props: [
    // Batteries and air conditioning on the roof
    {
      path: 'M24 18 L24 12 Q24 7 29 7 L118 7 Q123 7 123 12 L123 18 Z',
      width: 42,
      color: '#ffffff',
    },
    {
      path: 'M136 18 L136 13 Q136 10 139 10 L186 10 Q192 10 194 18 Z',
      width: 42,
      color: '#ffffff',
    },
    // Mirrors
    {
      path: 'M214 23 L222 23 Q227 23 227 28 L227 39 Q227 43 224 43 Q221 43 221 39 L221 29 L214 29 Z',
      width: 6,
      z: [-30, 30],
      color: '#2b2d36',
      bevel: 1.5,
      page: 'none',
    },
  ],
  wheels: [
    { x: 46, y: 97, radius: 16 },
    { x: 149, y: 97, radius: 16 },
  ],
  width: 60,
  taper: 0.04,
  worldLength: 3.5,
  sound: 'honk',
  livery: true,
  darkGlass: true,
  display: { from: 18, to: 29 },
};
