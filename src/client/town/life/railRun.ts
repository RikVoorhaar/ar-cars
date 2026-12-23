import type { Crossing, CrossingControl, RailLine } from '../layoutTypes.ts';
import { newSpot, Track } from './track.ts';

/** Pure timetable maths for lines with several trains: no shapes, no sounds. */
export interface RailRunOptions {
  /** Length of the line's own trains, which is also the longest one it can handle at crossings. */
  length: number;
  trains: number;
  cruise: number;
  accelerate?: number;
  brake?: number;
  /** Seconds at a station. */
  dwell?: number;
  /** Over how much track corners are rounded off. */
  smooth?: number;
  crossings?: readonly Crossing[];
  control?: CrossingControl;
  /** Where another line crosses at the same level. */
  diamonds?: readonly { x: number; z: number; lock: Lock }[];
  /** How many times faster trains go at a place on the map. */
  pace?: (x: number, z: number) => number;
}

/** Shared by the two lines that cross somewhere: one train at a time. */
export interface Lock {
  owner: RailTrain | null;
}
interface Diamond {
  start: number;
  end: number;
  lock: Lock;
  /** Where the owner's nose reaches the start, counted like its `s`; only if it is one of ours. */
  enterAt: number;
}

export interface RailTrain {
  /**
   * Where the nose is, along the track. Keeps counting up round after round, so that comparing two
   * places is a plain subtraction; `Track.sample` wraps it.
   */
  s: number;
  /** From nose to tail. May change while it runs; see `roomBehind`. */
  length: number;
  speed: number;
  /** Seconds it still stands at a station. */
  wait: number;
  /** Station where it stands or that comes next, as an index into `stations`. */
  station: number;
  /** Distance covered in the last update. */
  moved: number;
  /** Where it stops next, counted like `s`. */
  stopAt: number;
  hurry: number;
  /** It turns off the line at one place and stops at the other, both counted like `s`. */
  divert: { at: number; stop: number } | null;
}

/** One or more streets so close together that a train cannot wait between them. */
export interface Gate {
  members: { id: number; at: number; half: number; closed: boolean }[];
  /** Before the first and after the last street. */
  start: number;
  end: number;
  closed: boolean;
  /** Seconds since it last opened or closed. */
  age: number;
  /** Seconds without any car on it. */
  clear: number;
  /** The train it is closed for. */
  owner: RailTrain | null;
  /** Where the owner's nose reaches the start, counted like its `s`. */
  enterAt: number;
  /** The owner may go on, or cannot stop any more. */
  granted: boolean;
}

const TICK = 0.05;
/** How much faster a tapped train goes, and for how long. */
export const HURRY = 1.8;
const HURRY_SECONDS = 7;
/** Space between the noses of trains at rest and the tail of the train before them. */
const APART = 1.6;
/** Between the edge of the street and a waiting tram. */
const MARGIN = 0.95;
/** From the middle of a crossing of two lines to where trains wait. */
const DIAMOND = 2;
/** How long the barriers take to come down. */
export const LOWERING = 1.3;
/** The street has to be empty this long, so that a car just rolling up is seen. */
const SURE = 0.25;
/** After this long without the tram getting through, the cars get another turn. */
const PATIENCE = 10;
/** Cars get at least this long between two trams. */
const OPEN = 4;

export class RailRun {
  readonly track: Track;
  /** In the order of the track: each one follows the next, and the last one the first. */
  readonly trains: RailTrain[] = [];
  /** Where the middle of a train belongs at each station. */
  readonly stations: number[];
  readonly gates: Gate[];
  readonly length: number;
  readonly brake: number;
  private readonly cruise: number;
  private readonly accelerate: number;
  private readonly dwell: number;
  private readonly control: CrossingControl | undefined;
  private readonly diamonds: Diamond[];
  /** How much faster trains go, for every bit of the track. */
  private readonly paces: readonly number[];
  /** Where the nose stops at each station, for every length of train. */
  private readonly stops = new Map<number, (number | null)[]>();

  constructor(line: RailLine, options: RailRunOptions) {
    const { length, trains, cruise, crossings = [], control } = options;
    this.track = new Track(line.points, true, options.smooth ?? 0.8);
    this.length = length;
    this.cruise = cruise;
    this.accelerate = options.accelerate ?? 0.9;
    this.brake = options.brake ?? 0.9;
    this.dwell = options.dwell ?? 4;
    this.control = control;
    const round = this.track.length;
    this.gates = control ? makeGates(this.track, crossings, length) : [];
    this.diamonds = (options.diamonds ?? []).map(({ x, z, lock }) => {
      const at = this.track.nearest(x, z);
      return { start: at - DIAMOND, end: at + DIAMOND, lock, enterAt: 0 };
    });
    const { pace } = options;
    const spot = newSpot();
    this.paces = pace
      ? Array.from({ length: Math.ceil(round * 2) }, (_, i) => {
          this.track.sample(i / 2, spot);
          return pace(spot.x, spot.z);
        })
      : [];
    this.stations = line.stations
      .map((index) => line.points[index])
      .filter((p) => p !== undefined)
      .map((p) => this.track.nearest(p.x, p.z))
      .sort((a, b) => a - b);

    // Never so many that they cannot keep apart.
    const count = Math.max(1, Math.min(trains, Math.floor(round / (length + APART + 6))));
    const first = this.stopsFor(length).find((s) => s !== null) ?? length;
    for (let i = 0; i < count; i++) {
      // The first one arrives at a station; nobody starts on a street.
      let s = first - 7 + (i * round) / count;
      for (let k = 0; k < 400 && this.onStreet(s, length); k++) s += 0.25;
      this.insert(mod(s, round), length);
    }
  }

  private insert(s: number, length: number): RailTrain {
    const round = this.track.length;
    const train: RailTrain = {
      s: s + round,
      length,
      speed: 0,
      wait: 0,
      station: 0,
      moved: 0,
      stopAt: Infinity,
      hurry: 0,
      divert: null,
    };
    this.aim(train, false);
    // Right after the first train that is behind it.
    let behind = -1;
    let nearest = Infinity;
    this.trains.forEach((other, i) => {
      const d = mod(train.s - other.s, round);
      if (d < nearest) {
        nearest = d;
        behind = i;
      }
    });
    this.trains.splice(behind + 1, 0, train);
    return train;
  }

  /**
   * Adds a train that stands still with its nose here, unless it would be too close to another one
   * or on a street.
   */
  join(nose: number, length: number): RailTrain | null {
    return this.clearance(nose, length) >= 0
      ? this.insert(mod(nose, this.track.length), length)
      : null;
  }

  leave(train: RailTrain): void {
    const i = this.trains.indexOf(train);
    if (i < 0) return;
    this.trains.splice(i, 1);
    for (const gate of this.gates) if (gate.owner === train) this.setGate(gate, false, null);
    for (const { lock } of this.diamonds) if (lock.owner === train) lock.owner = null;
  }

  /** Spare room around a train that would stand here; below zero it does not fit. */
  clearance(nose: number, length: number): number {
    if (length + 4 > this.track.length || this.onStreet(nose, length)) return -1;
    const round = this.track.length;
    let spare = Infinity;
    for (const other of this.trains) {
      const ahead = mod(other.s - nose, round);
      // Its tail must be in front of us, and we in front of its nose.
      spare = Math.min(
        spare,
        ahead - other.length - APART - 0.5,
        round - ahead - length - this.needs(other),
      );
    }
    return spare;
  }

  /** How much longer a train can become at its tail without getting in the way. */
  roomBehind(train: RailTrain): number {
    const { trains } = this;
    const behind = trains[(trains.indexOf(train) - 1 + trains.length) % trains.length]!;
    if (behind === train) return this.track.length - train.length - 12;
    return mod(train.s - behind.s, this.track.length) - train.length - this.needs(behind);
  }

  /** The track that a train needs before its nose at this moment. */
  private needs(train: RailTrain): number {
    let need = APART + 0.5 + train.speed ** 2 / (2 * this.brake) + this.speedOf(train) * 2 * TICK;
    // Once let onto a street, it must be able to get off again.
    for (const gate of this.gates)
      if (gate.owner === train)
        need = Math.max(
          need,
          gate.enterAt - train.s + gate.end - gate.start + train.length + APART + 0.5,
        );
    for (const { lock, enterAt, start, end } of this.diamonds)
      if (lock.owner === train)
        need = Math.max(need, enterAt - train.s + end - start + train.length + APART + 0.5);
    return need;
  }

  private paceAt(s: number): number {
    const { paces } = this;
    return paces.length ? paces[Math.floor(mod(s, this.track.length) * 2) % paces.length]! : 1;
  }
  /** Distance per second. A train's own `speed` does not count the pace of where it is. */
  speedOf(train: RailTrain): number {
    return train.speed * this.paceAt(train.s);
  }

  /** Goes a little faster, and leaves the station sooner. */
  rush(train: RailTrain): void {
    train.hurry = HURRY_SECONDS;
    if (train.wait > 0) train.wait = Math.min(train.wait, 0.5);
  }

  update(dt: number): void {
    for (const train of this.trains) train.moved = 0;
    for (let left = Math.min(dt, 30); left > 1e-9; left -= TICK) this.step(Math.min(TICK, left));
  }

  private onStreet(nose: number, length: number): boolean {
    const round = this.track.length;
    return [...this.gates, ...this.diamonds].some(
      (g) => mod(g.end - (nose - length), round) < g.end - g.start + length,
    );
  }

  /** Where the nose stops at each of the `stations`; null where a train of this length cannot. */
  stopsFor(length: number): readonly (number | null)[] {
    let stops = this.stops.get(length);
    if (!stops) {
      stops = this.stations.map((middle) => {
        const s = this.clearOfStreets(middle + length / 2, length);
        return s === null ? null : mod(s, this.track.length);
      });
      this.stops.set(length, stops);
    }
    return stops;
  }

  /** Moves a stop along the track until the train stands on no street; null if that is far away. */
  private clearOfStreets(nose: number, length: number): number | null {
    for (let d = 0; d <= length; d += 0.1)
      for (const s of [nose + d, nose - d]) if (!this.onStreet(s, length)) return s;
    return null;
  }

  private aim(train: RailTrain, left: boolean): void {
    const stops = this.stopsFor(train.length);
    const round = this.track.length;
    let best = Infinity;
    for (let i = 0; i < stops.length; i++) {
      const stop = stops[i]!;
      if (stop === null) continue;
      let d = mod(stop - train.s, round);
      if (left && (d < 1e-6 || d > round - 1e-6)) d = round;
      if (d < best) {
        best = d;
        train.station = i;
      }
    }
    train.stopAt = train.s + best;
  }

  private step(seconds: number): void {
    const { trains, brake } = this;
    this.updateGates(seconds);
    this.updateDiamonds();
    for (let i = 0; i < trains.length; i++) {
      const train = trains[i]!;
      // Where trains go faster, time itself does: they still stop within the same distances.
      const dt = seconds * this.paceAt(train.s);
      if (train.hurry > 0) train.hurry -= seconds;
      if (train.wait > 0) {
        train.wait -= seconds;
        if (train.wait > 0) continue;
        train.wait = 0;
        this.aim(train, true);
      }
      const { divert } = train;
      const station = (divert ? divert.stop : train.stopAt) - train.s;
      const ahead = this.roomBefore(i);
      // Once it turns off, whoever is further along the line is not in its way.
      const passes = divert !== null && train.s + ahead > divert.at + 3;
      let room = Math.min(station, passes ? Infinity : ahead - APART);
      for (const gate of this.gates)
        if (!(gate.owner === train && gate.granted))
          room = Math.min(room, this.before(gate, train));
      for (const diamond of this.diamonds)
        if (diamond.lock.owner !== train) room = Math.min(room, this.before(diamond, train));
      // The highest speed from which it can still stop in time, whatever the next step brings.
      const safe = -brake * dt + Math.sqrt((brake * dt) ** 2 + 2 * brake * Math.max(0, room));
      const want = Math.min(this.cruise * (train.hurry > 0 ? HURRY : 1), safe);
      train.speed =
        want < train.speed
          ? Math.max(want, train.speed - brake * dt)
          : Math.min(want, train.speed + this.accelerate * dt);
      let ds = train.speed * dt;
      if (station - ds < 0.004) {
        ds = Math.max(0, station);
        train.speed = 0;
        train.wait = this.dwell;
      }
      train.s += ds;
      train.moved += ds;
    }
  }

  /** From the nose to a gate; a hair too far still counts as in front of it. */
  private before(gate: { start: number }, train: RailTrain): number {
    return mod(gate.start - train.s + 0.02, this.track.length) - 0.02;
  }

  /** From the nose to the tail of the train before it. */
  private roomBefore(i: number): number {
    const { trains } = this;
    if (trains.length < 2) return Infinity;
    const ahead = trains[(i + 1) % trains.length]!;
    return mod(ahead.s - trains[i]!.s, this.track.length) - ahead.length;
  }

  /** Hands out the crossings with other lines, and takes them back behind a train's tail. */
  private updateDiamonds(): void {
    const { trains, brake } = this;
    for (const diamond of this.diamonds) {
      const { lock, start, end } = diamond;
      if (lock.owner) {
        const past = lock.owner.s - diamond.enterAt - (end - start) - lock.owner.length;
        if (past >= 0 && trains.includes(lock.owner)) lock.owner = null;
        continue;
      }
      for (let i = 0; i < trains.length; i++) {
        const train = trains[i]!;
        const before = this.before(diamond, train);
        const lead = train.speed ** 2 / (2 * brake) + this.speedOf(train) * 3 * TICK + 0.5;
        if (before > lead || train.wait > 0 || train.stopAt - train.s < before) continue;
        // It must be able to get off again.
        if (this.roomBefore(i) - APART < before + end - start + train.length) continue;
        lock.owner = train;
        diamond.enterAt = train.s + before;
        break;
      }
    }
  }

  private updateGates(dt: number): void {
    const { control, brake, trains } = this;
    if (!control) return;
    const round = this.track.length;
    for (const gate of this.gates) {
      gate.age += dt;
      let empty = true;
      for (const { id } of gate.members) if (control.isCrossingOccupied(id)) empty = false;
      gate.clear = empty ? gate.clear + dt : 0;

      if (gate.closed) {
        const train = gate.owner!;
        const before = gate.enterAt - train.s;
        if (before + train.length + gate.end - gate.start <= 0) {
          this.setGate(gate, false, null);
          continue;
        }
        // Every street opens as soon as the tail has left it.
        for (const m of gate.members)
          if (m.closed && before + mod(m.at - gate.start, round) + m.half + train.length <= 0) {
            m.closed = false;
            control.setCrossingClosed(m.id, false);
          }
        // Once it cannot stop any more it has to go on, but nothing can drive onto the street then.
        const stopping = train.speed ** 2 / (2 * brake) + train.speed * TICK * 2;
        const committed = gate.granted && before < stopping;
        if (!committed) {
          gate.granted = gate.age >= LOWERING && gate.clear >= SURE;
          if (!gate.granted && gate.age > PATIENCE) this.setGate(gate, false, null);
        }
        continue;
      }

      if (gate.age < OPEN) continue;
      for (let i = 0; i < trains.length; i++) {
        const train = trains[i]!;
        const before = this.before(gate, train);
        const lead = train.speed ** 2 / (2 * brake) + train.speed * (LOWERING + SURE + 0.2) + 0.4;
        if (before > lead) continue;
        // It stops at a station first: wait until the doors are about to close.
        if (train.wait > LOWERING - 0.3) continue;
        if (train.wait <= 0 && train.stopAt - train.s < before) continue;
        // It must be able to get off the street as well.
        const through = before + gate.end - gate.start + train.length;
        if (this.roomBefore(i) - APART < through) continue;
        this.setGate(gate, true, train);
        gate.enterAt = train.s + before;
        break;
      }
    }
  }

  private setGate(gate: Gate, closed: boolean, owner: RailTrain | null): void {
    gate.closed = closed;
    gate.owner = owner;
    gate.granted = false;
    gate.age = 0;
    for (const m of gate.members) {
      if (m.closed !== closed) this.control!.setCrossingClosed(m.id, closed);
      m.closed = closed;
    }
  }
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

function makeGates(track: Track, crossings: readonly Crossing[], length: number): Gate[] {
  const round = track.length;
  const members = crossings
    .map((c) => ({
      id: c.id,
      at: track.nearest(c.x, c.z),
      half: c.roadWidth / 2 + MARGIN,
      closed: false,
    }))
    .sort((a, b) => a.at - b.at);
  const gates: Gate[] = [];
  for (const m of members) {
    const last = gates[gates.length - 1];
    if (last && m.at - m.half - last.end < length + 0.2) {
      last.members.push(m);
      last.end = Math.max(last.end, m.at + m.half);
    } else
      gates.push({
        members: [m],
        start: m.at - m.half,
        end: m.at + m.half,
        closed: false,
        age: OPEN,
        clear: 0,
        owner: null,
        enterAt: 0,
        granted: false,
      });
  }
  // The last and the first may belong together across the seam.
  const first = gates[0];
  const last = gates[gates.length - 1];
  if (first && last && first !== last && first.start + round - last.end < length + 0.2) {
    last.members.push(...first.members);
    last.end = first.end + round;
    gates.shift();
  }
  return gates;
}
