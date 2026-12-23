import { expect, it } from 'vitest';
import { vivid } from '../src/client/vehicle/vivid.ts';

it('brightens crayon and leaves paper, shadows and lines alone', () => {
  const neutral = [255, 255, 255, 255, 190, 192, 198, 255, 40, 38, 30, 255];
  const data = Uint8ClampedArray.from([...neutral, 240, 130, 110, 255]);
  vivid(data);
  expect([...data.slice(0, 12)]).toEqual(neutral);
  const [r, g, b] = data.slice(12);
  expect(r).toBeGreaterThan(235);
  expect(r! - Math.min(g!, b!)).toBeGreaterThan(180);
});
