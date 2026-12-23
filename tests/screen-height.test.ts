import { afterEach, expect, it, vi } from 'vitest';
import { missingHeight, trackScreenHeight } from '../src/client/screenHeight.ts';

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

afterEach(() => vi.unstubAllGlobals());
it('corrects the height once, although that changes what iOS reports', () => {
  vi.useFakeTimers();
  const listeners: (() => void)[] = [];
  let corrected = '';
  let changes = 0;
  const set = (value: string) => {
    if (value === corrected) return;
    corrected = value;
    changes++;
    // Every change is reported as a new size of the window.
    setTimeout(() => listeners.forEach((f) => f()), 16);
  };
  const height = () => (corrected ? 874 : 812);
  const probe = {
    style: {},
    get offsetHeight() {
      return height();
    },
  };
  vi.stubGlobal('navigator', { standalone: true });
  vi.stubGlobal('document', {
    createElement: () => probe,
    body: { append() {} },
    documentElement: {
      classList: { toggle() {} },
      style: { setProperty: (_: string, v: string) => set(v), removeProperty: () => set('') },
    },
  });
  vi.stubGlobal('getComputedStyle', () => ({ paddingTop: '62px' }));
  vi.stubGlobal('window', {
    screen: { width: 402, height: 874 },
    innerWidth: 402,
    get innerHeight() {
      return height();
    },
    matchMedia: () => ({ matches: true }),
    addEventListener: (_: string, f: () => void) => listeners.push(f),
  });
  trackScreenHeight();
  vi.advanceTimersByTime(10_000);
  vi.useRealTimers();
  expect(corrected).toBe('874px');
  expect(changes).toBe(1);
});
