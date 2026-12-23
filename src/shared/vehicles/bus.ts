import type { VehicleDef } from './types.ts';

const window = (x: number) =>
  `M${x + 4} 26 L${x + 21} 26 Q${x + 25} 26 ${x + 25} 30 L${x + 25} 48 Q${x + 25} 52 ${x + 21} 52 ` +
  `L${x + 4} 52 Q${x} 52 ${x} 48 L${x} 30 Q${x} 26 ${x + 4} 26 Z`;

/** A long bus with a row of windows. */
export const bus: VehicleDef = {
  id: 'bus',
  name: 'Bus',
  color: '#ffa630',
  pageIndex: 3,
  body: 'M14 99 Q5 99 5 90 L5 28 Q5 14 19 14 L203 14 Q217 14 219 27 L225 64 L225 90 Q225 99 216 99 Z',
  windows: [
    ...[14, 45, 76, 107, 138].map(window),
    'M204 26 L207 26 Q210 26 211 30 L214 48 Q215 52 212 52 L205 52 Q201 52 201 48 L201 29 Q201 26 204 26 Z',
  ],
  details: [
    // Folding door at the front
    'M173 92 L173 30 Q173 26 177 26 L191 26 Q195 26 195 30 L195 92 Z',
    'M184 26 L184 92',
    // Stripe
    'M5 61 L173 61',
    'M5 70 L173 70',
    // Lights
    'M206 72 A6 6 0 1 0 218 72 A6 6 0 1 0 206 72 Z',
    'M5 75 L9 75 Q12 75 12 78 L12 84 Q12 87 9 87 L5 87',
  ],
  wheels: [
    { x: 46, y: 95, radius: 17.5 },
    { x: 149, y: 95, radius: 17.5 },
  ],
  width: 61,
  taper: 0.06,
  worldLength: 3.5,
  sound: 'honk',
};
