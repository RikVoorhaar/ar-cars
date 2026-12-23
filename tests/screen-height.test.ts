import { expect, it } from 'vitest';
import { missingHeight } from '../src/client/screenHeight.ts';

it('fills the strip that iOS leaves under a translucent status bar', () => {
  expect(missingHeight(812, 874, 62)).toBe(874);
  expect(missingHeight(1156, 1180, 24)).toBe(1180);
});
it('leaves a page alone that has the right size', () => {
  // Whole screen, below an opaque status bar, and a window on an iPad.
  expect(missingHeight(874, 874, 62)).toBeNull();
  expect(missingHeight(812, 874, 0)).toBeNull();
  expect(missingHeight(1100, 1180, 24)).toBeNull();
});
