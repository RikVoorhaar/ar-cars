import { pitch, playNotes } from '../../audio.ts';
import type { CityLayout } from '../layoutTypes.ts';
import type { Actor, World } from './common.ts';
import { sculpt } from './sculpt.ts';

/** Semitones above C and how many beats each note lasts, with the seconds per beat. */
export interface Tune {
  notes: readonly (readonly [note: number, beats: number])[];
  beat: number;
}
const twice = <T>(line: readonly T[]) => [...line, ...line];
const FRERE_JACQUES_NOTES: Tune['notes'] = [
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
export const FRERE_JACQUES: Tune = { notes: FRERE_JACQUES_NOTES, beat: 0.42 };

/** The second half of both lines of the refrain. */
const LITTLE_BERRY: Tune['notes'] = [
  [-1, 1],
  [0, 1],
  [2, 2],
  [-1, 1],
  [0, 1],
  [2, 2],
  [0, 1],
  [-1, 1],
  [-3, 2],
];
/** The refrain of Kalinka, by Ivan Larionov, 1860. */
export const KALINKA: Tune = {
  notes: [[4, 2], [2, 2], ...LITTLE_BERRY, [4, 1], [4, 1], [2, 1], [2, 1], ...LITTLE_BERRY],
  beat: 0.24,
};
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

  constructor(private readonly tune: Tune) {}

  /** The note to play and how long to wait with it, or null if one is waiting already. */
  tap(now: number): { note: number; wait: number } | null {
    if (now < this.starts) return null;
    if (now - this.ends > FORGET) this.next = 0;
    const [note, beats] = this.tune.notes[this.next]!;
    this.next = (this.next + 1) % this.tune.notes.length;
    this.starts = Math.max(now, this.ends);
    this.ends = this.starts + beats * this.tune.beat;
    return { note, wait: this.starts - now };
  }
}

/** One stroke of a church bell. */
function ring(voice: string, note: number, wait: number): void {
  const f = pitch(note + 12);
  playNotes(
    voice,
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

/** Every tap on a church rings the next note of its tune. */
export function createChurches(world: World): Actor {
  const churches = world.layout.buildings.flatMap((b) =>
    b.kind === 'church'
      ? [createChurch(world, b)]
      : b.kind === 'orthodox'
        ? [createOnions(world, b)]
        : [],
  );
  return {
    update(dt, time) {
      for (const church of churches) church.update(dt, time);
    },
  };
}
type Building = CityLayout['buildings'][number];

/** Plays the notes one by one; `strike` is called when each one sounds. */
function createBell(tune: Tune, name: string, strike: () => void) {
  const melody = new Melody(tune);
  const waiting: number[] = [];
  let voice = 0;
  return {
    tap() {
      const stroke = melody.tap(performance.now() / 1000);
      if (!stroke) return;
      ring(`${name}${voice++ % 4}`, stroke.note, stroke.wait);
      waiting.push(stroke.wait);
    },
    update(dt: number) {
      for (let i = waiting.length - 1; i >= 0; i--) {
        waiting[i]! -= dt;
        if (waiting[i]! > 0) continue;
        waiting.splice(i, 1);
        strike();
      }
    },
  };
}

/** The church with the onion domes, which plays Kalinka. A little bell swings beside it. */
function createOnions(world: World, { x, z, width, depth, height }: Building): Actor {
  const { stage, bits } = world;
  // A frame with three bells beside it, where no tower hides them.
  const [fx, fz] = [x + width / 2 + 1.3, z + depth / 2 - 0.4];
  const frame = sculpt();
  for (const side of [-1, 1]) frame.box(0.1, 1.25, 0.1, 0xb07a4a, side * 0.72, 0.62, 0);
  frame.box(1.7, 0.1, 0.16, 0xb07a4a, 0, 1.24, 0);
  frame.box(1.8, 0.05, 0.4, 0x2fae8a, 0, 1.33, 0);
  stage.part(frame, { shadow: true }).at(fx, 0.12, fz).fix();
  const bells = [0.17, 0.13, 0.1].map((r, i) =>
    stage
      .part(
        sculpt()
          .tube(r * 0.5, r, r * 1.5, 0xffc83d, 0, -r * 0.95, 0, undefined, 10)
          .ball(r * 0.5, 0xffc83d, 0, -r * 0.2, 0, undefined, 7)
          .ball(r * 0.3, 0x6b4a2f, 0, -r * 1.75, 0, undefined, 5),
      )
      .at(fx + [-0.43, 0.02, 0.42][i]!, 1.3, fz),
  );
  const swing = [0, 0, 0];
  let turn = 0;
  let clock = 0;
  const bell = createBell(KALINKA, 'onions', () => {
    swing[turn % 3] = 0.7;
    bits.note(bells[turn++ % 3]!.x, 1.6, fz + 0.2, 1);
    bits.note(x + (Math.random() - 0.5) * 1.6, height - 0.6, z + 0.8, 1);
  });
  const middle = stage.part(null).at(x, 0, z).fix();
  for (const [y, r] of [
    [1, 1.9],
    [3.4, 1.3],
    [5, 0.9],
  ] as const)
    world.tappable(middle, y, r, bell.tap);
  world.tappable(stage.part(null).at(fx, 0, fz).fix(), 0.9, 0.7, bell.tap);
  return {
    update(dt) {
      bell.update(dt);
      clock += dt * 9;
      bells.forEach((part, i) => {
        swing[i]! *= Math.exp(-1.4 * dt);
        part.rx = Math.sin(clock + i) * swing[i]!;
      });
    },
  };
}

/** The bell in the church tower, which plays Frère Jacques. */
function createChurch(world: World, { x, z, width, height }: Building): Actor {
  const { stage, bits } = world;
  const tower = x - width / 2 + 0.6;
  const shape = sculpt()
    .tube(0.13, 0.29, 0.36, 0xffc83d, 0, -0.26, 0, undefined, 12)
    .ball(0.13, 0xffc83d, 0, -0.09, 0, [1, 0.7, 1], 8)
    .tube(0.31, 0.31, 0.05, 0xf0a92a, 0, -0.44, 0, undefined, 12)
    .ball(0.075, 0x6b4a2f, 0, -0.5, 0, undefined, 6);
  const bell = stage.part(shape, { shadow: true }).at(tower, 2.97, z);

  let swing = 0;
  let phase = 0;
  const chimes = createBell(FRERE_JACQUES, 'church', () => {
    if (swing < 0.05) phase = 0;
    swing = 0.65;
    bits.note(tower, height - 1.2, z + 0.5, 1);
  });
  const { tap } = chimes;
  const handle = stage.part(null).at(tower, 0, z).fix();
  for (let k = 0; k < 4; k++) world.tappable(handle, (height * (k + 0.5)) / 4, 0.65, tap);
  const nave = stage
    .part(null)
    .at(x + 0.7, 0, z)
    .fix();
  world.tappable(nave, 1.2, 1.5, tap);

  return {
    update(dt) {
      chimes.update(dt);
      swing *= Math.exp(-1.1 * dt);
      phase += dt * 7.5;
      bell.rz = Math.sin(phase) * swing;
    },
  };
}
