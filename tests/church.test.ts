import { expect, it } from 'vitest';
import { FRERE_JACQUES, KALINKA, Melody, type Tune } from '../src/client/town/life/church.ts';

/** When each note sounds, for someone who taps every `gap` seconds. */
function play(tune: Tune, gap: number, taps: number): { note: number; at: number }[] {
  const melody = new Melody(tune);
  return Array.from({ length: taps }, (_, i) => {
    const stroke = melody.tap(i * gap);
    return stroke ? [{ note: stroke.note, at: i * gap + stroke.wait }] : [];
  }).flat();
}

it.each([
  ['Frère Jacques', FRERE_JACQUES],
  ['Kalinka', KALINKA],
])('plays %s in perfect rhythm however fast one taps', (_name, tune) => {
  for (const gap of [0.05, 0.11, 0.2]) {
    const played = play(tune, gap, 1000).slice(0, tune.notes.length);
    let at = 0;
    tune.notes.forEach(([note, beats], i) => {
      expect(played[i]!.note).toBe(note);
      expect(played[i]!.at).toBeCloseTo(at, 6);
      at += beats * tune.beat;
    });
  }
});

it('plays one note for every slow tap, at once, and starts again after a long rest', () => {
  const slow = play(FRERE_JACQUES, 1, 40);
  expect(slow.map((s) => s.at)).toEqual(Array.from({ length: 40 }, (_, i) => i));
  expect(slow.map((s) => s.note).slice(0, 8)).toEqual([0, 2, 4, 0, 0, 2, 4, 0]);
  const melody = new Melody(FRERE_JACQUES);
  melody.tap(0);
  expect(melody.tap(5)!.note).toBe(2);
  expect(melody.tap(100)!.note).toBe(0);
});
