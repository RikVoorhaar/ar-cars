import { pitch, playNotes } from '../../audio.ts';
import type { Actor, World } from './common.ts';
import { sculpt } from './sculpt.ts';

/** Frère Jacques: semitones above C, and how many beats each note lasts. */
const twice = <T>(line: readonly T[]) => [...line, ...line];
export const FRERE_JACQUES: readonly (readonly [note: number, beats: number])[] = [
  ...twice([
    [0, 1],
    [2, 1],
    [4, 1],
    [0, 1],
  ] as const),
  ...twice([
    [4, 1],
    [5, 1],
    [7, 2],
  ] as const),
  ...twice([
    [7, 0.5],
    [9, 0.5],
    [7, 0.5],
    [5, 0.5],
    [4, 1],
    [0, 1],
  ] as const),
  ...twice([
    [0, 1],
    [-5, 1],
    [0, 2],
  ] as const),
];
/** Seconds per beat. */
export const BEAT = 0.42;
/** After this long without a tap, it starts from the top. */
const FORGET = 30;

/**
 * Hands out one note of the melody per tap. A note that is asked for too early waits for its turn,
 * so that hammering plays the melody in perfect rhythm. Only one note waits at a time.
 */
export class Melody {
  private next = 0;
  /** When the latest note starts, and when it makes room for the next one, in seconds. */
  private starts = -Infinity;
  private ends = -Infinity;

  /** The note to play and how long to wait with it, or null if one is waiting already. */
  tap(now: number): { note: number; wait: number } | null {
    if (now < this.starts) return null;
    if (now - this.ends > FORGET) this.next = 0;
    const [note, beats] = FRERE_JACQUES[this.next]!;
    this.next = (this.next + 1) % FRERE_JACQUES.length;
    this.starts = Math.max(now, this.ends);
    this.ends = this.starts + beats * BEAT;
    return { note, wait: this.starts - now };
  }
}

/** One stroke of a church bell. */
function ring(voice: number, note: number, wait: number): void {
  const f = pitch(note + 12);
  playNotes(
    `church${voice}`,
    (
      [
        [0.5, 0.16, 1.5],
        [1, 0.34, 1.5],
        [2, 0.14, 0.9],
        [3.01, 0.07, 0.5],
        [4.2, 0.05, 0.25],
      ] as const
    ).map(([times, gain, length]) => ({
      at: wait,
      length,
      frequency: f * times,
      gain,
      attack: 0.004,
      pluck: true,
    })),
    0.8,
  );
}

/** The bell in the church tower: every tap rings the next note of Frère Jacques. */
export function createChurch(world: World): Actor {
  const { stage, bits, layout } = world;
  const church = layout.buildings.find((b) => b.kind === 'church');
  if (!church) return { update() {} };
  const { x, z, width, height } = church;
  const tower = x - width / 2 + 0.6;
  const shape = sculpt()
    .tube(0.13, 0.29, 0.36, 0xffc83d, 0, -0.26, 0, undefined, 12)
    .ball(0.13, 0xffc83d, 0, -0.09, 0, [1, 0.7, 1], 8)
    .tube(0.31, 0.31, 0.05, 0xf0a92a, 0, -0.44, 0, undefined, 12)
    .ball(0.075, 0x6b4a2f, 0, -0.5, 0, undefined, 6);
  const bell = stage.part(shape, { shadow: true }).at(tower, 2.97, z);

  const melody = new Melody();
  const waiting: number[] = [];
  let voice = 0;
  let swing = 0;
  let phase = 0;
  const tap = () => {
    const stroke = melody.tap(performance.now() / 1000);
    if (!stroke) return;
    ring(voice++ % 4, stroke.note, stroke.wait);
    waiting.push(stroke.wait);
  };
  const handle = stage.part(null).at(tower, 0, z).fix();
  for (let k = 0; k < 4; k++) world.tappable(handle, (height * (k + 0.5)) / 4, 0.65, tap);
  const nave = stage
    .part(null)
    .at(x + 0.7, 0, z)
    .fix();
  world.tappable(nave, 1.2, 1.5, tap);

  return {
    update(dt) {
      for (let i = waiting.length - 1; i >= 0; i--) {
        waiting[i]! -= dt;
        if (waiting[i]! > 0) continue;
        waiting.splice(i, 1);
        if (swing < 0.05) phase = 0;
        swing = 0.65;
        bits.note(tower, height - 1.2, z + 0.5, 1);
      }
      swing *= Math.exp(-1.1 * dt);
      phase += dt * 7.5;
      bell.rz = Math.sin(phase) * swing;
    },
  };
}
