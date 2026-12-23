import type { VehicleDef } from './types.ts';

const RUNGS = [26, 40, 54, 68, 82, 96, 110, 124, 138];
const locker = (x: number) =>
  `M${x} 40 L${x + 32} 40 L${x + 32} 68 L${x} 68 Z M${x} 47 L${x + 32} 47 M${x} 54 L${x + 32} 54 ` +
  `M${x + 11} 61 L${x + 21} 61`;

/** A fire truck with a ladder on the roof, lockers with shutters and a rolled-up hose. */
export const firetruck: VehicleDef = {
  id: 'firetruck',
  name: 'Fire truck',
  color: '#f2433b',
  pageIndex: 4,
  body:
    'M14 97 Q5 97 5 88 L5 38 Q5 30 13 30 L153 30 Q155 21 165 21 L201 21 Q212 21 215 31 L225 62 ' +
    'L225 88 Q225 97 216 97 Z',
  windows: [
    'M169 31 L198 31 Q204 31 206 37 L211 51 Q212 56 207 56 L169 56 Q165 56 165 52 L165 35 Q165 31 169 31 Z',
  ],
  details: [
    ...[14, 52, 90].map(locker),
    // Wavy hose around a reel
    'M88 86 A8 8 0 1 0 104 86 A8 8 0 1 0 88 86 Z M92.5 86 A3.5 3.5 0 1 0 99.5 86 A3.5 3.5 0 1 0 92.5 86 Z',
    'M104 86 Q112 78 120 86 T136 86',
    // Cab
    'M155 34 L155 80',
    'M167 64 L177 64',
    'M208 72 A5.5 5.5 0 1 0 219 72 A5.5 5.5 0 1 0 208 72 Z',
    // Ladder rungs
    ...RUNGS.map((x) => `M${x} 10 L${x} 20`),
  ],
  props: [
    // Ladder: two rails, with rungs between them, on two stands
    {
      path: 'M14 8 L148 8 Q152 8 152 12 L152 18 Q152 22 148 22 L14 22 Q10 22 10 18 L10 12 Q10 8 14 8 Z',
      width: 5,
      z: [-15, 15],
      color: '#ffd75e',
      bevel: 1.5,
    },
    {
      path: RUNGS.map((x) => `M${x - 2} 13 h4 v4 h-4 Z`).join(' '),
      width: 27,
      color: '#fff3cf',
      bevel: 0,
      page: 'none',
    },
    {
      path: 'M24 20 L36 20 L36 33 L24 33 Z M122 20 L134 20 L134 33 L122 33 Z',
      width: 34,
      color: '#8d93a3',
      bevel: 0,
    },
    // Blue lights on the cab
    {
      path: 'M177 24 L177 15 Q177 10 182 10 L192 10 Q197 10 197 15 L197 24 Z',
      width: 20,
      z: [-14, 14],
      color: '#2f8cff',
      lamp: true,
    },
  ],
  wheels: [
    { x: 46, y: 94, radius: 19 },
    { x: 182, y: 94, radius: 19 },
  ],
  width: 65,
  taper: 0.06,
  worldLength: 3.3,
  sound: 'siren',
};
