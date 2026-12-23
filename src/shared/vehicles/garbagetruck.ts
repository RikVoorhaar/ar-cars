import type { VehicleDef } from './types.ts';

/** An arrow of the ring on its side, turned around the middle of that ring. */
const arrow = (turn: number) => {
  const [x, y] = [98, 50];
  const at = (dx: number, dy: number) => {
    const [s, c] = [Math.sin(turn), Math.cos(turn)];
    return `${(x + dx * c - dy * s).toFixed(1)} ${(y + dx * s + dy * c).toFixed(1)}`;
  };
  return `M${at(-9, -16)} L${at(3, -16)} L${at(3, -21)} L${at(13, -12.5)} L${at(3, -4)} L${at(3, -9)} L${at(-9, -9)} Z`;
};
const THIRD = (Math.PI * 2) / 3;

/** A garbage truck that lifts a bin at its back. */
export const garbagetruck: VehicleDef = {
  id: 'garbagetruck',
  name: 'Garbage truck',
  color: '#3fc46b',
  pageIndex: 25,
  body:
    'M42 95 Q34 95 34 87 L34 62 L26 40 Q24 34 29 28 L41 15 Q44 12 49 12 L142 12 Q149 12 149 19 L149 34 ' +
    'L154 34 Q155 25 164 25 L198 25 Q207 25 210 33 L220 60 Q222 64 222 69 L222 87 Q222 95 214 95 Z',
  windows: [
    'M169 34 L196 34 Q201 34 203 39 L208 53 Q209 58 204 58 L169 58 Q165 58 165 54 L165 38 Q165 34 169 34 Z',
  ],
  details: [
    // The part that opens at the back
    'M64 12 L56 40 L56 78',
    'M34 78 L149 78 M149 34 L149 82',
    'M133 22 L133 70',
    // Cab
    'M158 64 L158 82 M158 64 L214 64',
    'M168 70 L178 70',
    'M206 74 A5.5 5.5 0 1 0 217 74 A5.5 5.5 0 1 0 206 74 Z',
  ],
  accents: [0, THIRD, 2 * THIRD].map((turn) => ({ path: arrow(turn), color: '#ffffff' })),
  props: [
    // A bin on its way up, with a lid, and the arm that holds it
    {
      path: 'M10 46 L29 40 L36 70 Q37 75 32 76 L20 79 Q16 80 15 76 Z',
      width: 25,
      color: '#3d8bfd',
      bevel: 2,
    },
    {
      path: 'M7 41 L28 34 Q31 33 32 36 Q33 39 30 40 L10 47 Q7 48 6 45 Q5 42 7 41 Z',
      width: 29,
      color: '#ffd23f',
      bevel: 1.2,
    },
    {
      path: 'M176 27 L176 20 Q176 15 181 15 L187 15 Q192 15 192 20 L192 27 Z',
      shape: 'round',
      color: '#ff7a1a',
      lamp: true,
    },
  ],
  wheels: [
    { x: 66, y: 94, radius: 18 },
    { x: 106, y: 94, radius: 18 },
    { x: 186, y: 94, radius: 18 },
  ],
  width: 64,
  taper: 0.06,
  worldLength: 3,
  sound: 'backup',
};
