import { expect, it } from 'vitest';
import { Quality } from '../src/client/town/quality.ts';

const run = (quality: Quality, ms: number, frames: number) => {
  for (let i = 0; i < frames; i++) quality.sample(ms);
};

it('stays sharp on a fast device, also with a hiccup now and then', () => {
  const quality = new Quality();
  for (let i = 0; i < 100; i++) {
    run(quality, 16.7, 50);
    run(quality, 80, 5);
  }
  expect(quality.pixelRatio).toBe(2);
});

it('steps down as far as needed when that helps', () => {
  const quality = new Quality();
  for (let i = 0; i < 5000; i++) quality.sample([45, 36, 28, 25][quality.level]!);
  expect(quality.pixelRatio).toBe(1);
  const other = new Quality();
  for (let i = 0; i < 5000; i++) other.sample([33, 17, 17, 17][other.level]!);
  expect(other.level).toBe(1);
});

it('stays sharp when frames are capped rather than slow', () => {
  const quality = new Quality();
  run(quality, 33.3, 5000);
  expect(quality.pixelRatio).toBe(2);
});
