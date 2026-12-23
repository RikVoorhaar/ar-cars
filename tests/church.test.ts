import { expect, it } from 'vitest';
import { BEAT, FRERE_JACQUES, Melody } from '../src/client/town/life/church.ts';

/** When each note sounds, for someone who taps every `gap` seconds. */
function play(gap: number, taps: number): { note: number; at: number }[] {
  const melody = new Melody();
  return Array.from({ length: taps }, (_, i) => {
    const stroke = melody.tap(i * gap);
    return stroke ? [{ note: stroke.note, at: i * gap + stroke.wait }] : [];
  }).flat();
}

it('plays Frère Jacques in perfect rhythm however fast one taps', () => {
  for (const gap of [0.05, 0.11, 0.2]) {
    const played = play(gap, 1000).slice(0, FRERE_JACQUES.length);
    let at = 0;
    FRERE_JACQUES.forEach(([note, beats], i) => {
      expect(played[i]!.note).toBe(note);
      expect(played[i]!.at).toBeCloseTo(at, 6);
      at += beats * BEAT;
    });
  }
});

it('plays one note for every slow tap, at once, and starts again after a long rest', () => {
  const slow = play(1, 40);
  expect(slow.map((s) => s.at)).toEqual(Array.from({ length: 40 }, (_, i) => i));
  expect(slow.map((s) => s.note).slice(0, 8)).toEqual([0, 2, 4, 0, 0, 2, 4, 0]);
  const melody = new Melody();
  melody.tap(0);
  expect(melody.tap(5)!.note).toBe(2);
  expect(melody.tap(100)!.note).toBe(0);
});
