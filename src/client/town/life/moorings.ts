import type { CityLayout } from '../layoutTypes.ts';
import { HURRY, RailRun, type RailTrain } from './railRun.ts';
import { Track, type Spot } from './track.ts';

/** Which boats sail and which ones lie in the port: pure maths, like the timetable of the trains. */
const CRUISE = 2.1;
const BACKWARDS = 1.3;
const ACCELERATE = 0.6;
const BRAKE = 0.9;
/** Free water behind a moored boat. */
const STERN = 0.35;
/** A boat waits this far before the end of its berth's way until there is room on the lane. */
const WAIT = 5.2;
/** How far a boat sails past its berth, and what it needs behind it to come back. */
const PAST = 0.3;
const TURNING = 4.3;
const HURRY_SECONDS = 6;
/** With more than this many at sea, some come in by themselves. */
export const MOST_SAILING = 4;
/** Longest boat that fits a berth. */
export const LONGEST = 5;

const mod = (a: number, n: number) => ((a % n) + n) % n;

export type BoatState = 'away' | 'moored' | 'leaving' | 'sailing' | 'coming' | 'backing';

export interface Berth {
  track: Track;
  /** Place on the lane where its way ends. */
  end: number;
}

export class Boat {
  state: BoatState = 'away';
  berth: Berth | null = null;
  train: RailTrain | null = null;
  /** Along the berth's way and then the lane, or along the lane without a berth. */
  nose = 0;
  speed = 0;
  /** Distance covered in the last update, negative when it goes backwards. */
  moved = 0;
  hurry = 0;
  /** What `train.s` is where the berth's way starts. */
  base = 0;

  constructor(
    private readonly lane: RailRun,
    readonly length: number,
  ) {}

  sample(s: number, out: Spot): Spot {
    const { berth, lane } = this;
    if (!berth) return lane.track.sample(s, out);
    const over = s - berth.track.length;
    // On its way in it is still on the lane, before and past the berth.
    return over > 0 || this.state === 'coming'
      ? lane.track.sample(berth.end + over, out)
      : berth.track.sample(s, out);
  }
}

export class Moorings {
  readonly lane: RailRun;
  readonly berths: readonly Berth[];
  readonly boats: Boat[] = [];
  /** How many boats should come in. */
  due = 0;
  private last: Boat | null = null;

  constructor(port: CityLayout['port']) {
    this.lane = new RailRun(
      { points: port.lane, stations: [], tunnels: [] },
      {
        length: LONGEST,
        trains: 1,
        cruise: CRUISE,
        accelerate: ACCELERATE,
        brake: BRAKE,
        dwell: 1,
      },
    );
    this.lane.leave(this.lane.trains[0]!);
    this.berths = port.berths.map((points) => {
      const last = points[points.length - 1]!;
      return { track: new Track(points, false), end: this.lane.track.nearest(last.x, last.z) };
    });
  }

  get sailing(): number {
    return this.boats.filter((b) => b.train && b.state !== 'coming' && b.state !== 'backing')
      .length;
  }

  add(length: number): Boat {
    const boat = new Boat(this.lane, Math.min(length, LONGEST));
    this.boats.push(boat);
    return boat;
  }

  remove(boat: Boat): void {
    this.withdraw(boat);
    this.boats.splice(this.boats.indexOf(boat), 1);
    if (this.last === boat) this.last = null;
  }

  /** Takes it out of the water for now. */
  withdraw(boat: Boat): void {
    if (boat.train) this.lane.leave(boat.train);
    boat.train = null;
    boat.berth = null;
    boat.state = 'away';
    boat.speed = 0;
    boat.base = 0;
  }

  /** Puts a boat in a free berth; false when there is none. */
  moor(boat: Boat): boolean {
    const berth = this.berths.find((b) => this.isFree(b));
    if (!berth) return false;
    boat.berth = berth;
    boat.state = 'moored';
    boat.speed = 0;
    boat.nose = boat.length + STERN;
    return true;
  }

  /** Puts a boat on the lane, as far as possible from the others; false when it is full. */
  launch(boat: Boat): boolean {
    let best = 1;
    let at = -1;
    for (let s = 0; s < this.lane.track.length; s += 1) {
      const spare = this.lane.clearance(s, boat.length);
      if (spare > best) {
        best = spare;
        at = s;
      }
    }
    const train = at < 0 ? null : this.lane.join(at, boat.length);
    if (!train) return false;
    boat.train = train;
    boat.berth = null;
    boat.state = 'sailing';
    boat.base = 0;
    boat.nose = train.s;
    return true;
  }

  /** Sets sail, or sails faster. With `swap` another one comes in for it. True when it sets off. */
  tap(boat: Boat, swap = true): boolean {
    boat.hurry = HURRY_SECONDS;
    if (boat.train && boat.state !== 'backing') this.lane.rush(boat.train);
    // Halfway back into the port it may change its mind, once it is off the lane.
    if (boat.train || !(boat.state === 'moored' || boat.state === 'backing')) return false;
    if (swap) this.due++;
    boat.state = 'leaving';
    this.last = boat;
    return true;
  }

  update(dt: number): void {
    this.lane.update(dt);
    for (const boat of this.boats) {
      const before = boat.nose;
      const { state } = boat;
      if (boat.hurry > 0) boat.hurry -= dt;
      if (state === 'backing') this.back(boat, dt);
      else if (boat.train) this.follow(boat, boat.train);
      else if (state === 'leaving') this.leave(boat, dt);
      const moved = boat.nose - before;
      // On another way it counts from another place.
      boat.moved = Math.abs(moved) < 2 ? moved : boat.speed * dt;
    }
    if (this.due > 0 || this.sailing > MOST_SAILING) this.invite();
  }

  private isFree(berth: Berth): boolean {
    return !this.boats.some((b) => b.berth === berth);
  }

  /** The lane moves it. */
  private follow(boat: Boat, train: RailTrain): void {
    const { berth } = boat;
    boat.speed = train.speed;
    boat.nose = train.s - boat.base;
    if (boat.state === 'leaving' && berth && boat.nose - boat.length > berth.track.length) {
      boat.berth = null;
      boat.state = 'sailing';
      boat.base = 0;
      boat.nose = train.s;
    } else if (
      boat.state === 'coming' &&
      train.speed === 0 &&
      train.divert!.stop - train.s < 0.02
    ) {
      boat.state = 'backing';
      boat.speed = 0;
    }
  }

  private leave(boat: Boat, dt: number): void {
    const { track } = boat.berth!;
    const { lane } = this;
    const room = Math.max(0, track.length - WAIT - boat.nose);
    const safe = -BRAKE * dt + Math.sqrt((BRAKE * dt) ** 2 + 2 * BRAKE * room);
    const want = Math.min(CRUISE * (boat.hurry > 0 ? HURRY : 1), safe);
    boat.speed =
      want < boat.speed
        ? Math.max(0, want, boat.speed - BRAKE * dt)
        : Math.min(want, boat.speed + ACCELERATE * 1.5 * dt);
    boat.nose += Math.min(room, boat.speed * dt);
    const at = boat.berth!.end - (track.length - boat.nose);
    if (lane.clearance(at, boat.length) < boat.speed ** 2 / (2 * BRAKE)) return;
    const train = lane.join(at, boat.length);
    if (!train) return;
    train.speed = boat.speed;
    train.hurry = boat.hurry;
    boat.train = train;
    boat.base = train.s - boat.nose;
  }

  /** Backwards into its berth, with the bow to the sea. */
  private back(boat: Boat, dt: number): void {
    const { track } = boat.berth!;
    const room = Math.max(0, boat.nose - boat.length - STERN);
    const safe = -BRAKE * dt + Math.sqrt((BRAKE * dt) ** 2 + BRAKE * room);
    boat.speed = Math.min(BACKWARDS, safe, boat.speed + ACCELERATE * dt);
    boat.nose -= Math.min(room, boat.speed * dt);
    if (boat.train && boat.nose < track.length - WAIT) {
      this.lane.leave(boat.train);
      boat.train = null;
    }
    if (room > 0.01) return;
    boat.nose = boat.length + STERN;
    boat.speed = 0;
    boat.state = 'moored';
  }

  /** Lets the next boat that comes along stop just past a free berth. */
  private invite(): void {
    if (this.boats.some((b) => b.state === 'coming' || (b.state === 'backing' && b.train))) return;
    const { lane } = this;
    const round = lane.track.length;
    const sailing = this.boats.filter((b) => b.state === 'sailing' && b.train);
    for (const boat of sailing) {
      if (boat === this.last && sailing.length > 1) continue;
      const train = boat.train!;
      const brake = train.speed ** 2 / (2 * BRAKE);
      const berth = this.berths.find((b) => {
        const to = mod(b.end + boat.length + PAST - train.s, round);
        return to > brake + 3 && to < brake + 16 && this.isFree(b);
      });
      if (!berth || lane.roomBehind(train) < TURNING + 1) continue;
      const stop = train.s + mod(berth.end + boat.length + PAST - train.s, round);
      train.divert = { at: Infinity, stop };
      train.length = boat.length + TURNING;
      boat.berth = berth;
      boat.state = 'coming';
      boat.base = stop - boat.length - PAST - berth.track.length;
      boat.nose = train.s - boat.base;
      if (this.due > 0) this.due--;
      return;
    }
  }
}
