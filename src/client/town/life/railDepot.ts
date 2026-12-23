import type { CityLayout } from '../layoutTypes.ts';
import { HURRY, type RailRun, type RailTrain } from './railRun.ts';
import { Shuttle } from './shuttle.ts';
import { Track, type Spot } from './track.ts';

/** A siding that leaves the line, and joins it again further on. */
export interface Siding {
  track: Track;
  /** Places on the line where it starts and ends. */
  start: number;
  end: number;
  /** Resting trains stay between these distances along the siding. */
  from: number;
  to: number;
  /** Kept free for others. */
  reserved: boolean;
  /** Not for tall trains. */
  low: boolean;
}

export function makeSidings(line: Track, yard: CityLayout['railYard']): Siding[] {
  return yard.sidings.map(({ points, from, to }) => {
    const [first, last] = [points[0]!, points[points.length - 1]!];
    return {
      track: new Track(points, false),
      start: line.nearest(first.x, first.z),
      end: line.nearest(last.x, last.z),
      from,
      to,
      reserved: false,
      low: false,
    };
  });
}

const CRUISE = 2.9;
const ACCELERATE = 1.1;
const BRAKE = 1.2;
/** A train belongs to the line until its tail is this far onto the siding. */
const CLEAR = 3;
/** Seconds that a tapped train is in a hurry. */
const HURRY_SECONDS = 7;
/** From here to the switch it can still be told to turn off. */
const NOTICE = 6;

const mod = (a: number, n: number) => ((a % n) + n) % n;

export type MoverState = 'parked' | 'leaving' | 'line' | 'arriving';

/** A train that lives in the yard and on the line. It samples whatever track it is on. */
export class Mover {
  state: MoverState = 'line';
  siding: Siding | null = null;
  /** While it is in the hands of the line. */
  train: RailTrain | null = null;
  speed = 0;
  /** Distance covered in the last update; negative when it rolls back. */
  moved = 0;
  /** Along the siding, or along the line without one. */
  nose = 0;
  hurry = 0;
  /** What `train.s` is where the siding starts. */
  base = 0;
  readonly shuttle: Shuttle;

  constructor(
    private readonly line: RailRun,
    readonly length: number,
    readonly tall: boolean,
    index: number,
  ) {
    this.shuttle = new Shuttle(0, 7 + ((index * 3) % 7), 3 + index * 2.5);
  }

  /** Seconds it still stands at a station. */
  get wait(): number {
    return this.state === 'line' && this.train ? this.train.wait : 0;
  }

  /** A place on its own track, counted like `nose`. */
  sample(s: number, out: Spot): Spot {
    const { siding, line } = this;
    if (!siding) return line.track.sample(s, out);
    if (s < 0) return line.track.sample(siding.start + s, out);
    if (s > siding.track.length)
      return line.track.sample(siding.end + s - siding.track.length, out);
    return siding.track.sample(s, out);
  }
}

/**
 * Sends resting trains out onto the line, and lets as many others come in to rest: pure maths. The
 * line itself has to be updated first.
 */
export class RailDepot {
  readonly movers: Mover[] = [];
  /** How many trains should still come in. */
  due = 0;
  private last: Mover | null = null;

  constructor(
    readonly line: RailRun,
    readonly sidings: readonly Siding[],
  ) {}

  /** Takes a train that is on the line already. */
  adopt(train: RailTrain, tall = false): Mover {
    const mover = new Mover(this.line, train.length, tall, this.movers.length);
    mover.train = train;
    mover.nose = train.s;
    this.movers.push(mover);
    return mover;
  }

  /** A train at rest; null when it does not fit anywhere. */
  park(length: number, tall = false, wish = 0): Mover | null {
    const mover = new Mover(this.line, length, tall, this.movers.length);
    const n = this.sidings.length;
    const siding = this.sidings
      .map((_, i) => this.sidings[(i + wish) % n]!)
      .find((s) => this.fits(mover, s));
    if (!siding) return null;
    this.movers.push(mover);
    mover.siding = siding;
    mover.nose = siding.from + length;
    this.rest(mover);
    return mover;
  }

  /** Off it goes when it is at rest, and faster when it drives. True when it sets off now. */
  tap(mover: Mover): boolean {
    mover.hurry = HURRY_SECONDS;
    if (mover.train) this.line.rush(mover.train);
    if (mover.train || mover.state === 'leaving') return false;
    // One that is just rolling in did not make it to its place, so nobody else is due either.
    if (mover.state === 'parked' || mover.state === 'arriving') this.due++;
    mover.state = 'leaving';
    this.last = mover;
    return true;
  }

  update(dt: number): void {
    for (const mover of this.movers) {
      const before = mover.nose;
      if (mover.hurry > 0) mover.hurry -= dt;
      if (mover.train) this.follow(mover, mover.train);
      else if (mover.state === 'parked') {
        mover.shuttle.update(dt);
        mover.nose = mover.siding!.from + mover.length + mover.shuttle.at;
        mover.speed = mover.shuttle.speed;
      } else this.drive(mover, dt);
      // On another track it counts from another place.
      const moved = mover.nose - before;
      mover.moved = Math.abs(moved) < 3 ? moved : mover.speed * dt;
    }
    if (this.due > 0) this.invite();
  }

  private fits(mover: Mover, siding: Siding): boolean {
    return (
      !siding.reserved &&
      !(siding.low && mover.tall) &&
      siding.to - siding.from >= mover.length &&
      !this.movers.some((m) => m.siding === siding)
    );
  }

  private rest(mover: Mover): void {
    const { from, to } = mover.siding!;
    mover.state = 'parked';
    mover.speed = 0;
    mover.shuttle.reach = to - from - mover.length;
  }

  /** The line moves it. */
  private follow(mover: Mover, train: RailTrain): void {
    mover.speed = train.speed;
    const { siding } = mover;
    if (!siding) {
      mover.nose = train.s;
      return;
    }
    mover.nose = train.s - mover.base;
    const tail = mover.nose - mover.length;
    if (mover.state === 'arriving' && tail > CLEAR) {
      this.line.leave(train);
      mover.train = null;
      train.divert = null;
    } else if (mover.state === 'leaving' && tail > siding.track.length) {
      mover.siding = null;
      mover.state = 'line';
      mover.nose = train.s;
    }
  }

  /** By itself, on a siding. */
  private drive(mover: Mover, dt: number): void {
    const siding = mover.siding!;
    const leaving = mover.state === 'leaving';
    const stop = leaving ? siding.to : siding.from + mover.length;
    const room = Math.max(0, stop - mover.nose);
    const want = Math.min(
      CRUISE * (mover.hurry > 0 && leaving ? HURRY : 1),
      -BRAKE * dt + Math.sqrt((BRAKE * dt) ** 2 + 2 * BRAKE * room),
    );
    mover.speed =
      want < mover.speed
        ? Math.max(0, want, mover.speed - BRAKE * dt)
        : Math.min(want, mover.speed + ACCELERATE * dt);
    mover.nose += Math.min(room, mover.speed * dt);
    if (stop - mover.nose < 0.004) {
      mover.nose = stop;
      mover.speed = 0;
      if (!leaving) {
        this.rest(mover);
        mover.shuttle.reset(mover.shuttle.reach > 0 ? 9 : 0);
      }
    }
    if (leaving && mover.nose > siding.to - 5) this.merge(mover, siding);
  }

  /** Goes on to the line as soon as there is room; until then it waits at the end. */
  private merge(mover: Mover, siding: Siding): void {
    const { line } = this;
    const at = siding.end - (siding.track.length - mover.nose);
    if (line.clearance(at, mover.length) < mover.speed ** 2 / (2 * line.brake)) return;
    const train = line.join(at, mover.length);
    if (!train) return;
    train.speed = mover.speed;
    train.hurry = mover.hurry;
    mover.train = train;
    mover.base = train.s - mover.nose;
  }

  /** Lets the next train that comes along turn off to a free siding. */
  private invite(): void {
    if (this.movers.some((m) => m.state === 'arriving' && m.train)) return;
    const round = this.line.track.length;
    const driving = this.movers.filter((m) => m.state === 'line' && m.train);
    for (const mover of driving) {
      // Not the one that has only just left, unless it is all alone.
      if (mover === this.last && driving.length > 1) continue;
      const train = mover.train!;
      const siding = this.sidings.find(
        (s) => mod(s.start - train.s, round) < NOTICE && this.fits(mover, s),
      );
      if (!siding || train.wait > 0) continue;
      mover.base = train.s + mod(siding.start - train.s, round);
      train.divert = { at: mover.base, stop: mover.base + siding.from + mover.length };
      mover.siding = siding;
      mover.state = 'arriving';
      mover.nose = train.s - mover.base;
      this.due--;
      return;
    }
  }
}
