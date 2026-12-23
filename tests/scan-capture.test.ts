import { describe, expect, it } from 'vitest';
import { CaptureGate } from '../src/client/scan/capture.ts';
import { PAGE_CORNERS } from '../src/client/scan/detect.ts';
import type { FrameScan } from '../src/client/scan/detect.ts';
import { VEHICLES } from '../src/shared/vehicles/index.ts';

const seen = (x = 0, blur = 0.5): FrameScan => ({
  detection: {
    vehicle: VEHICLES[0]!,
    corners: PAGE_CORNERS.map((p) => ({ x: p.x * 4 + x, y: p.y * 4 })),
  },
  seen: [true, true, true, true],
  outlines: [],
  blur,
});
const nothing: FrameScan = {
  detection: null,
  seen: [false, false, false, false],
  outlines: [],
  blur: Infinity,
};

/** Feeds frames at 30 per second; returns the time of capture and the last frame that was kept. */
function run(frames: (i: number) => FrameScan, count = 150) {
  const gate = new CaptureGate();
  let kept = -1;
  for (let i = 0; i < count; i++) {
    const step = gate.update(frames(i), i * 33);
    if (step.keep) kept = i;
    if (step.capture) return { at: i * 33, kept };
  }
  return null;
}

describe('CaptureGate', () => {
  it('captures about half a second after the page is held still', () => {
    expect(run((i) => seen(i % 2 ? 2 : 0))!.at).toBeLessThan(550);
  });
  it('uses the sharpest frame', () => {
    expect(run((i) => seen(0, i === 7 ? 0.4 : 0.6))!.kept).toBe(7);
  });
  it('waits while the page moves', () => {
    expect(run((i) => seen(i * 40))).toBeNull();
    expect(run((i) => seen(Math.min(i, 30) * 40))!.at).toBeGreaterThan(30 * 33 + 400);
  });
  it('waits for focus, but not forever', () => {
    expect(run((i) => seen(0, i < 24 ? 2 : 0.5))!.kept).toBe(24);
    expect(run(() => seen(0, 1))!.at).toBeGreaterThan(1100);
    expect(run(() => seen(0, 5))!.at).toBeLessThan(2700);
  });
  it('forgives a dropped frame, but not a missing page', () => {
    expect(run((i) => (i % 5 === 4 ? nothing : seen()))!.at).toBeLessThan(600);
    expect(run((i) => (i % 14 < 10 ? nothing : seen()))).toBeNull();
    expect(run(() => nothing)).toBeNull();
  });
});
