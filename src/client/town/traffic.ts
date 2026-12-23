import type { CrossingControl } from './layoutTypes.ts';
import { carPose, type Lane, type Network, type Pose } from './network.ts';
import { createRandom, type Random } from './random.ts';

/**
 * Traffic without any rendering. Cars keep their distance along their own path, and may only
 * enter a junction after reserving their turn. A turn is granted when the whole car fits on the
 * road behind the junction. Inside, a car waits just before the path of every car whose turn was
 * granted earlier; as nobody waits for a later one, junctions always clear.
 *
 * Where the light rail crosses a street works like a junction with a single way through. So cars
 * only start to cross when there is room for them on the other side.
 */
const CRUISE = 3;
const ACCELERATION = 3;
const BRAKING = 4;
const GAP = 0.5;
/** How much faster a tapped car goes, how much harder it leans into bends, and for how long. */
const BOOST = 1.75;
const BOOST_CORNERING = 1.7;
const BOOST_SECONDS = 6;
/** How much faster everybody goes during a celebration, and how long it takes to get there. */
const RUSH = 2;
const RUSH_RAMP = 0.5;
/** Behind a car that is still turning, whose tail swings out. */
const BEND_GAP = 1;
const STOP_LINE_MARGIN = 0.45;
/** How sharply a car may brake for barriers that close when it had already been let through. */
const HARD_BRAKING = 6;
/** Sideways acceleration that sets the speed in bends. */
const CORNERING = 2.6;
const MAX_FRAME = 0.1;
const MAX_STEP = 1 / 30;
/** After this long, cars that need little room may not keep snatching it from a waiting bus. */
const PATIENCE = 8;
/** Until a car has waited this long, others may still slip through before it. */
const COURTESY = 5;
/** A car may start a crossed turn early if it can get at least this far. */
const HEAD_START = 0.5;

export interface TrafficCar {
  readonly id: string;
  readonly length: number;
  speed: number;
  /** Total distance driven, for spinning wheels. */
  travelled: number;
  /** Lane under the front bumper, and how far along it the bumper is. */
  lane: Lane;
  s: number;
}
interface Car extends TrafficCar {
  cruise: number;
  /** Seconds that it still goes faster. */
  boost: number;
  /** Lanes the car has just left, newest first, as far back as its tail reaches. */
  trail: Lane[];
  /** The granted turn, from the stop line until the tail has left it. */
  turn: Lane | null;
  /** Race cars never leave their lane of the circuit, and diggers never leave their site. */
  home: Home | null;
  /** Counts up with every granted turn; lower goes first. */
  order: number;
  requestedAt: number | null;
}
/** How many times faster everything goes with this many seconds left of a celebration. */
export const rushPace = (left: number): number =>
  1 + (RUSH - 1) * Math.min(1, Math.max(0, left) / RUSH_RAMP);
interface Waiting {
  id: string;
  length: number;
  entrance: boolean;
  home: Home | null;
}
/** A lane of the circuit, the construction site or the farm. */
export type Home = 'inner' | 'outer' | 'site' | 'farm';
const belongs = (lane: Lane, home: Home) =>
  home === 'site' || home === 'farm' ? !!lane[home] : lane.race === home;

export class Traffic implements CrossingControl {
  private readonly cars = new Map<string, Car>();
  private waiting: Waiting[] = [];
  private readonly barred = new Set<number>();
  private time = 0;
  /** Seconds left in which everybody goes faster. */
  private rushing = 0;
  private granted = 0;
  private readonly random: Random;
  readonly network: Network;

  constructor(network: Network, seed: number) {
    this.network = network;
    this.random = createRandom(seed);
  }

  /** The car appears as soon as there is room, possibly right away. */
  add(id: string, length: number, options: { entrance?: boolean; home?: Home } = {}): void {
    this.remove(id);
    const { entrance = false, home = null } = options;
    this.waiting.push({ id, length, entrance, home });
    this.admitWaiting();
  }

  remove(id: string): void {
    this.cars.delete(id);
    this.waiting = this.waiting.filter((w) => w.id !== id);
  }

  /** The car, or undefined while it is still waiting for room. */
  get(id: string): TrafficCar | undefined {
    return this.cars.get(id);
  }

  /** Goes faster for a while. The rules of the road stay the same. */
  boost(id: string): void {
    const car = this.cars.get(id);
    if (car) car.boost = BOOST_SECONDS;
  }

  /** Everybody goes twice as fast for this many seconds. */
  rush(seconds: number): void {
    this.rushing = seconds;
  }

  get driving(): Iterable<TrafficCar> {
    return this.cars.values();
  }

  pose(id: string): Pose | undefined {
    const car = this.cars.get(id);
    return car && carPose(car.length, (d) => this.behind(car, d));
  }

  /** Long pauses, such as a tab in the background, are skipped rather than caught up. */
  step(dt: number): void {
    let left = Math.min(Math.max(dt, 0), MAX_FRAME);
    if (this.rushing > 0) {
      // Time itself runs faster, so that everybody still brakes and turns as well as before.
      const pace = rushPace(this.rushing);
      this.rushing -= left;
      left *= pace;
    }
    while (left > 1e-9) {
      const h = Math.min(left, MAX_STEP);
      left -= h;
      this.time += h;
      this.admitWaiting();
      this.grantTurns();
      for (const car of this.cars.values()) this.drive(car, h);
    }
  }

  /** Cars that can still stop do; the others drive on. */
  setCrossingClosed(id: number, closed: boolean): void {
    if (!closed) {
      this.barred.delete(id);
      return;
    }
    this.barred.add(id);
    for (const car of this.cars.values()) {
      if (car.turn?.crossing !== id) continue;
      const room = -this.frontOnTurn(car) - STOP_LINE_MARGIN;
      if (room < car.speed ** 2 / (2 * HARD_BRAKING)) continue;
      car.turn = null;
    }
  }

  /** A car that can no longer stop before the crossing counts as being on it. */
  isCrossingOccupied(id: number): boolean {
    for (const { turn } of this.cars.values()) if (turn?.crossing === id) return true;
    return false;
  }

  private behind(car: Car, distance: number) {
    let s = car.s - distance;
    let lane = car.lane;
    for (const previous of car.trail) {
      if (s >= 0) break;
      lane = previous;
      s += lane.path.length;
    }
    return lane.path.pointAt(s);
  }

  /** Where on `lane` the car's tail is; negative if it is further back, null if not on this lane's path. */
  private rearOn(car: Car, lane: Lane): number | null {
    let s = car.s;
    if (car.lane === lane) return s - car.length;
    for (const previous of car.trail) {
      if (s - car.length >= 0) return null; // the tail has already left the trail
      s += previous.path.length;
      if (previous === lane) return s - car.length;
    }
    return null;
  }

  /** Free road from `from` on `lane` to the nearest tail ahead, or to the end of the lane. */
  private clearance(
    lane: Lane,
    from: number,
    self: Car | null,
  ): { distance: number; blocked: boolean } {
    let nearest = Infinity;
    for (const other of this.cars.values()) {
      if (other === self) continue;
      const rear = this.rearOn(other, lane);
      if (rear !== null && rear + other.length > from) nearest = Math.min(nearest, rear);
    }
    return nearest < lane.path.length
      ? { distance: nearest - from, blocked: true }
      : { distance: lane.path.length - from, blocked: false };
  }

  private admitWaiting(): void {
    if (this.waiting.length === 0) return;
    this.waiting = this.waiting.filter(
      (w) => !(w.entrance ? this.enter(w) : this.placeAnywhere(w)),
    );
  }

  private enter({ id, length }: Waiting): boolean {
    const lane = this.network.lanes[this.network.entrance]!;
    const s = length + 0.1;
    if (this.clearance(lane, 0, null).distance < s + GAP) return false;
    this.place(id, length, lane, s);
    return true;
  }

  private placeAnywhere({ id, length, home }: Waiting): boolean {
    const roads = this.network.lanes.filter(
      (l) => l.kind === 'road' && (home ? belongs(l, home) : l.race !== 'inner'),
    );
    for (let attempt = 0; attempt < 40; attempt++) {
      const lane = roads[Math.floor(this.random() * roads.length)]!;
      const room = lane.path.length - STOP_LINE_MARGIN - length;
      if (room < 0) continue;
      const s = length + this.random() * room;
      const free = [...this.cars.values()].every((other) => {
        // Someone on their way in needs the start of this road.
        if (other.turn?.next[0] === lane.id) return false;
        const rear = this.rearOn(other, lane);
        return rear === null || rear > s + GAP || rear + other.length < s - length - GAP;
      });
      if (!free) continue;
      this.place(id, length, lane, s, home);
      return true;
    }
    return false;
  }

  private place(id: string, length: number, lane: Lane, s: number, home: Home | null = null): void {
    this.cars.set(id, {
      id,
      length,
      lane,
      s,
      speed: 0,
      travelled: 0,
      trail: [],
      turn: null,
      home,
      order: 0,
      requestedAt: null,
      boost: 0,
      cruise: CRUISE * (0.88 + 0.24 * this.random()),
    });
  }

  /** Room left at the start of a road after everyone who already has a turn into it. */
  private roomOn(lane: Lane): number {
    let room = lane.path.length - STOP_LINE_MARGIN;
    let promised = 0;
    for (const car of this.cars.values()) {
      if (car.turn?.next[0] === lane.id) promised += car.length + GAP;
      else {
        const rear = this.rearOn(car, lane);
        if (rear !== null) room = Math.min(room, rear - GAP);
      }
    }
    return room - promised;
  }

  /** How far a car's front is along its granted turn; negative on the way to it. */
  private frontOnTurn(car: Car): number {
    if (car.lane === car.turn) return car.s;
    return car.lane.id === car.turn!.next[0]
      ? car.turn!.path.length + car.s
      : car.s - car.lane.path.length;
  }

  /** Free distance to the path of cars that go first on this junction. */
  private yielding(car: Car): number {
    if (!car.turn) return Infinity;
    const front = this.frontOnTurn(car);
    let free = Infinity;
    for (const other of this.cars.values()) {
      if (!other.turn || other.order >= car.order) continue;
      const mine = car.turn.conflicts.get(other.turn.id);
      if (!mine || front > mine.enter + 0.01) continue;
      const { clear } = other.turn.conflicts.get(car.turn.id)!;
      if (this.frontOnTurn(other) - other.length < clear) free = Math.min(free, mine.enter - front);
    }
    return free;
  }

  private grantTurns(): void {
    const requests: Car[] = [];
    const closed = new Set<number>();
    for (const car of this.cars.values()) {
      if (car.turn) {
        for (const [id, { clear }] of car.turn.conflicts) {
          const enter = this.network.lanes[id]!.conflicts.get(car.turn.id)?.enter ?? 0;
          if (enter < HEAD_START && this.frontOnTurn(car) - car.length < clear) closed.add(id);
        }
      }
      if (car.turn || car.lane.kind === 'turn') continue;
      const toLine = car.lane.path.length - car.s;
      if (toLine > (car.speed * car.speed) / (2 * BRAKING) + 0.6) continue;
      if (this.clearance(car.lane, car.s, car).blocked) continue;
      car.requestedAt ??= this.time;
      requests.push(car);
    }
    requests.sort((a, b) => a.requestedAt! - b.requestedAt!);

    const held = new Set<number>();
    const heldRoads = new Set<number>();
    for (const car of requests) {
      const options = car.lane.next
        .map((id) => this.network.lanes[id]!)
        .filter((turn) => !car.home || belongs(this.network.lanes[turn.next[0]!]!, car.home))
        .filter((turn) => turn.crossing === undefined || !this.barred.has(turn.crossing));
      if (options.length === 0) continue;
      const open = options.filter(
        (turn) =>
          !heldRoads.has(turn.next[0]!) &&
          this.roomOn(this.network.lanes[turn.next[0]!]!) >= car.length,
      );
      const free = open.filter(
        (turn) => !closed.has(turn.id) && ![...turn.conflicts.keys()].some((id) => held.has(id)),
      );
      const turn = this.choose(free);
      if (turn) {
        car.turn = turn;
        car.order = ++this.granted;
        car.requestedAt = null;
        for (const id of turn.conflicts.keys()) {
          if (this.network.lanes[id]!.conflicts.get(turn.id)!.enter < HEAD_START) closed.add(id);
        }
        continue;
      }
      const waited = this.time - car.requestedAt!;
      // Later cars may no longer take what this one is waiting for.
      if (waited > COURTESY) for (const t of open) held.add(t.id);
      // Only every other period, so that holding a road can never cause a standstill itself.
      if (open.length === 0 && waited % (2 * PATIENCE) > PATIENCE) {
        for (const t of options) heldRoads.add(t.next[0]!);
      }
    }
  }

  /** Random, but emptier roads are more attractive. */
  private choose(turns: Lane[]): Lane | undefined {
    const weights = turns.map((turn) => {
      const road = this.network.lanes[turn.next[0]!]!;
      // Racing is fun, so nobody drives past the bridge too often.
      const fun = road.race === 'bridge' && !turn.race ? 2.5 : 1;
      return fun * (0.15 + Math.max(0, this.roomOn(road)) / road.path.length);
    });
    let pick = this.random() * weights.reduce((a, b) => a + b, 0);
    return turns.find((_, i) => (pick -= weights[i]!) < 0) ?? turns[turns.length - 1];
  }

  /**
   * Where everything goes faster, time itself does for whoever drives there. So a car still brakes
   * and bends within the same distances.
   */
  private drive(car: Car, seconds: number): void {
    const dt = seconds * (car.lane.pace?.(car.s) ?? 1);
    // How far the road ahead is free, looking through a granted turn.
    let { distance, blocked } = this.clearance(car.lane, car.s, car);
    let lane = car.lane;
    while (!blocked && distance < 4) {
      const next =
        lane === car.turn
          ? this.network.lanes[lane.next[0]!]
          : lane.kind === 'turn'
            ? undefined
            : car.turn;
      if (!next) break;
      const ahead = this.clearance(next, 0, car);
      distance += ahead.distance;
      blocked = ahead.blocked;
      lane = next;
    }
    const margin = !blocked ? STOP_LINE_MARGIN : lane.kind === 'turn' ? BEND_GAP : GAP;
    const free = Math.max(0, Math.min(distance - margin, this.yielding(car)));

    const boosted = car.boost > 0;
    if (boosted) car.boost -= seconds;
    const cruise = car.cruise * (boosted ? BOOST : 1);
    const target = Math.min(cruise, this.bendSpeed(car), Math.sqrt(2 * BRAKING * free));
    car.speed =
      target > car.speed
        ? Math.min(target, car.speed + ACCELERATION * (boosted ? 1.5 : 1) * dt)
        : Math.max(target, car.speed - 2 * BRAKING * dt);
    const move = Math.min(car.speed * dt, free);
    car.s += move;
    car.travelled += move;

    while (car.s >= car.lane.path.length) {
      const next = car.lane === car.turn ? this.network.lanes[car.lane.next[0]!]! : car.turn;
      if (!next) break;
      car.s -= car.lane.path.length;
      car.trail.unshift(car.lane);
      car.trail.length = Math.min(car.trail.length, 3);
      car.lane = next;
    }
    if (car.turn && car.lane.id === car.turn.next[0] && car.s >= car.length) {
      car.turn = null;
      car.trail = [];
    }
  }

  private bendSpeed(car: Car): number {
    let radius = Infinity;
    for (const ahead of [0, 0.7, 1.4]) {
      const over = car.s + ahead - car.lane.path.length;
      if (over <= 0) radius = Math.min(radius, car.lane.path.radiusAt(car.s + ahead));
      else if (car.turn && car.lane !== car.turn)
        radius = Math.min(radius, car.turn.path.radiusAt(over));
    }
    return Math.sqrt(CORNERING * (car.boost > 0 ? BOOST_CORNERING : 1) * radius);
  }
}
