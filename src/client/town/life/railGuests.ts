import * as THREE from 'three';
import type { RailRole } from '../../../shared/vehicles/types.ts';
import type { Vehicle } from '../../vehicle/types.ts';
import type { GuestTrains, TapTarget } from '../layoutTypes.ts';
import { clamp, ease, type Actor, type World } from './common.ts';
import type { RailRun, RailTrain } from './railRun.ts';
import { isInside, RAIL_TOP } from './railTrack.ts';
import { Shuttle } from './shuttle.ts';
import { newSpot, type Spot, type Track } from './track.ts';

export interface GuestLine {
  run: RailRun;
  /** Out of sight between these distances. */
  tunnels: readonly (readonly [number, number])[];
}
export type GuestLines = Partial<Record<RailRole['line'], GuestLine>>;
/** A stretch of siding in the rail yard that is kept free for guests. */
export interface GuestSiding {
  track: Track;
  from: number;
  to: number;
}

/** Scanned trains on one line at once; the oldest ones rest in the rail yard. */
const MOST_TRAINS = 4;
const GAP = 0.16;
/** Between two trains on the siding. */
const BETWEEN = 0.6;
/** Seconds between two attempts to find room, and for how long the tunnel is preferred. */
const RETRY = 0.4;
const PATIENCE = 15;
/** A new wagon pops up once the cars behind it have rolled back, counted like `size`. */
const ROLLING = -3;

interface Car {
  vehicle: Vehicle;
  /** The rear car of a unit looks backwards. */
  way: 1 | -1;
  /** From the nose of its train to its own middle; glides when a wagon before it is taken away. */
  offset: number;
  /** 0 to 1 while it pops up; below 0 it still waits. */
  size: number;
  target: TapTarget;
  /** Seconds until it hops, when a wave runs along the train. */
  delay: number;
}

interface Guest {
  id: string;
  rail: RailRole;
  cars: Car[];
  onTap: () => void;
  /** Counts up in the order in which they were scanned. */
  order: number;
  entrance: boolean;
}

/** What moves as one: a unit, an engine with its wagons, or wagons waiting for an engine. */
interface Train {
  members: Guest[];
  line: RailRole['line'];
  /** On the line; null while it waits for room, or rests in the yard. */
  running: RailTrain | null;
  /** Its nose in the yard; null when it is not there. */
  parked: number | null;
  /** Seconds that it has been waiting for a place on the line. */
  waited: number;
}

const a = newSpot();
const b = newSpot();

/** Trains from drawings: engines that pull scanned wagons, and short trains on the city lines. */
export class RailGuests implements GuestTrains, Actor {
  readonly object = new THREE.Group();
  private readonly guests = new Map<string, Guest>();
  private trains: Train[] = [];
  private plan: ReadonlyMap<string, readonly string[]> = new Map();
  private next = 0;
  private retry = 0;

  constructor(
    private readonly world: Pick<World, 'bits' | 'effects'>,
    private readonly lines: GuestLines,
    private readonly siding: GuestSiding | null,
    /** Shared with the rest of the life in the city. */
    private readonly targets: TapTarget[],
  ) {}

  add(
    id: string,
    vehicles: Vehicle[],
    rail: RailRole,
    { entrance, onTap }: { entrance: boolean; onTap: () => void },
  ): void {
    this.remove(id);
    if (vehicles.length === 0) return;
    const guest: Guest = { id, rail, cars: [], onTap, order: this.next++, entrance };
    guest.cars = vehicles.map((vehicle, i) => {
      vehicle.object.rotation.order = 'YZX';
      vehicle.object.visible = false;
      this.object.add(vehicle.object);
      const car: Car = {
        vehicle,
        way: rail.role === 'unit' && i > 0 ? -1 : 1,
        offset: 0,
        size: 0,
        delay: -1,
        target: {
          position: new THREE.Vector3(),
          radius: 0.95,
          follow: true,
          tap: () => this.tap(guest, car),
        },
      };
      this.targets.push(car.target);
      return car;
    });
    this.guests.set(id, guest);
    if (rail.role !== 'wagon') {
      const train: Train = {
        members: [guest],
        line: rail.line,
        running: null,
        parked: null,
        waited: entrance ? 0 : PATIENCE,
      };
      this.trains.push(train);
      layOut(train);
    } else this.trains.push(waiting(guest));
    this.arrange();
    this.settle();
    this.place(0, 0);
  }

  remove(id: string): void {
    const guest = this.guests.get(id);
    if (!guest) return;
    this.guests.delete(id);
    const train = this.trains.find((t) => t.members.includes(guest));
    for (const { vehicle, target } of guest.cars) {
      const i = this.targets.indexOf(target);
      if (i >= 0) this.targets.splice(i, 1);
      vehicle.object.removeFromParent();
      vehicle.dispose();
    }
    if (train) {
      train.members = train.members.filter((m) => m !== guest);
      // Without its engine a train falls apart, and its wagons look for another one.
      if (guest.rail.role !== 'wagon' || train.members.length === 0) this.drop(train);
    }
    this.arrange();
    this.settle();
    this.place(0, 0);
  }

  couple(plan: ReadonlyMap<string, readonly string[]>): void {
    this.plan = plan;
    this.arrange();
    this.settle();
    this.place(0, 0);
  }

  locate(id: string): THREE.Vector3 | null {
    return this.guests.get(id)?.cars[0]!.target.position ?? null;
  }

  /** Where everybody is, for tests: the ids per train, engine first. */
  get overview(): { ids: string[]; line: RailRole['line']; state: 'line' | 'yard' | 'away' }[] {
    return this.trains.map((t) => ({
      ids: t.members.map((m) => m.id),
      line: t.line,
      state: t.running ? 'line' : t.parked === null ? 'away' : 'yard',
    }));
  }

  /** After the lines themselves have moved their trains. */
  update(dt: number): void {
    if (this.guests.size === 0) return;
    this.retry -= dt;
    if (this.retry <= 0) {
      this.retry = RETRY;
      for (const train of this.trains) if (!train.running) train.waited += RETRY;
      this.arrange();
      this.settle();
    }
    this.place(dt, dt);
  }

  dispose(): void {
    for (const id of [...this.guests.keys()]) this.remove(id);
  }

  private tap(guest: Guest, from: Car): void {
    guest.onTap();
    const train = this.trains.find((t) => t.members.includes(guest));
    if (!train) return;
    if (train.running) this.lines[train.line]?.run.rush(train.running);
    else {
      this.shuttle.go();
      // Off to the line, as if it had just been scanned; the oldest one there comes in for it.
      const engine = train.members[0]!;
      if (engine.rail.role !== 'wagon' && train.waited >= PATIENCE) {
        engine.order = this.next++;
        this.puffs(train);
      }
    }
    const cars = carsOf(train);
    const at = cars.indexOf(from);
    cars.forEach((car, i) => {
      if (car.delay < 0) car.delay = Math.abs(i - at) * 0.09;
    });
    const { x, y, z } = from.target.position;
    const { bits } = this.world;
    if (train.line === 'railway') for (let i = 0; i < 3; i++) bits.puff(x, y + 0.8, z, 0.36);
    else if (train.line === 'lightRail') bits.note(x, y + 0.8, z, 3);
    else bits.heart(x, y + 0.8, z, 3);
  }

  /** Wagons that lost their engine wait on their own again. */
  private drop(train: Train): void {
    if (train.running) this.lines[train.line]?.run.leave(train.running);
    this.trains = this.trains.filter((t) => t !== train);
    for (const wagon of train.members) {
      wagon.entrance = false;
      this.trains.push(waiting(wagon));
    }
  }

  /** Puts the wagons where they belong, and decides which trains run and which ones rest. */
  private arrange(): void {
    // First everybody who has to go, so that a wagon can go from one train to another.
    for (const train of this.trains) {
      const [first, ...wagons] = train.members;
      if (first!.rail.role === 'wagon') continue;
      const plan = this.plan.get(first!.id) ?? [];
      const gone = wagons.filter((w) => !plan.includes(w.id));
      const stay = wagons.filter((w) => plan.includes(w.id));
      const order = [...stay].sort((p, q) => plan.indexOf(p.id) - plan.indexOf(q.id));
      const swapped = order.some((w, i) => w !== stay[i]);
      if (gone.length === 0 && !swapped) continue;
      train.members = [first!, ...order];
      for (const wagon of gone) {
        for (const { target } of wagon.cars) this.puff(target.position);
        this.trains.push(waiting(wagon));
      }
      if (swapped) {
        // They pop up in their new places.
        layOut(train);
        for (const car of order.flatMap((w) => w.cars)) car.size = 0;
      }
    }
    for (const train of this.trains) {
      const [first] = train.members;
      if (first!.rail.role === 'wagon') continue;
      const plan = this.plan.get(first!.id) ?? [];
      for (const id of plan) {
        const wagon = this.trains.find(
          (t) => t.members[0]!.id === id && t.members[0]!.rail.role === 'wagon',
        );
        if (!wagon) continue;
        const guest = wagon.members[0]!;
        const extra = guest.cars.reduce((sum, c) => sum + c.vehicle.length + GAP, 0);
        // A running train takes it on as soon as there is room behind.
        if (train.running && this.lines[train.line]!.run.roomBehind(train.running) < extra) break;
        this.trains = this.trains.filter((t) => t !== wagon);
        const order = [...train.members.slice(1), guest];
        order.sort((p, q) => plan.indexOf(p.id) - plan.indexOf(q.id));
        train.members = [first!, ...order];
        const cars = carsOf(train);
        const last = cars.at(-1) === guest.cars.at(-1);
        const places = placesOf(cars);
        for (const car of guest.cars) {
          car.size = last ? 0 : ROLLING;
          car.offset = places[cars.indexOf(car)]!;
        }
        if (train.running) train.running.length = lengthOf(train);
      }
    }

    for (const [name, line] of Object.entries(this.lines) as [RailRole['line'], GuestLine][]) {
      const { run, tunnels } = line;
      // The newest ones run.
      const here = this.trains
        .filter((t) => t.line === name && t.members[0]!.rail.role !== 'wagon')
        .sort((p, q) => q.members[0]!.order - p.members[0]!.order);
      const own = run.trains.filter((r) => !here.some((t) => t.running === r));
      let taken = own.reduce((sum, r) => sum + r.length + SPACE, 0);
      let full = false;
      const wanted = here.filter((train, i) => {
        taken += lengthOf(train) + SPACE;
        full ||= i >= MOST_TRAINS || taken > run.track.length * 0.85;
        return !full;
      });
      for (const train of here)
        if (train.running && !wanted.includes(train)) {
          this.puffs(train);
          run.leave(train.running);
          train.running = null;
        }
      for (const train of wanted) {
        if (train.running) continue;
        const length = lengthOf(train);
        const nose = this.entry(run, tunnels, name, length, train.waited >= PATIENCE);
        if (nose === null) continue;
        train.running = run.join(nose, length);
        if (!train.running) continue;
        train.parked = null;
        const hidden = isInside(tunnels, run.track.length, nose - length * 0.8, nose);
        for (const car of carsOf(train)) car.size = hidden ? 1 : 0;
        if (!train.members[0]!.entrance) continue;
        train.members[0]!.entrance = false;
        run.track.sample(nose, a);
        this.world.effects.confetti(new THREE.Vector3(a.x, a.y + 1.5, a.z));
      }
    }
  }

  /** A place to join the line: just inside the end of a tunnel, or else beside the rail yard. */
  private entry(
    run: RailRun,
    tunnels: GuestLine['tunnels'],
    name: RailRole['line'],
    length: number,
    anywhere: boolean,
  ): number | null {
    for (const [, to] of tunnels) if (run.clearance(to - 0.3, length) >= 0) return to - 0.3;
    if (tunnels.length === 0 && name === 'lightRail' && this.siding) {
      const { track, from, to } = this.siding;
      track.sample((from + to) / 2, a);
      const near = run.track.nearest(a.x, a.z) + length / 2;
      for (let d = 0; d < 12; d += 0.5) if (run.clearance(near + d, length) >= 0) return near + d;
    } else if (tunnels.length > 0 && !anywhere) return null;
    if (!anywhere && name === 'lightRail') return null;
    // As far as possible from all others.
    let best = 0;
    let at: number | null = null;
    for (let s = 0; s < run.track.length; s += 1) {
      const spare = run.clearance(s, length);
      if (spare > best) {
        best = spare;
        at = s;
      }
    }
    return at;
  }

  /** Gives everyone without a line a place on the siding, engines first; the rest stays away. */
  private settle(): void {
    const resting = this.trains.filter((t) => !t.running);
    if (resting.length === 0) return;
    const rank = (t: Train) => (t.members[0]!.rail.role === 'wagon' ? 1 : 0);
    resting.sort((p, q) => rank(p) - rank(q) || p.members[0]!.order - q.members[0]!.order);
    const { siding } = this;
    let at = siding ? siding.to : 0;
    for (const train of resting) {
      // Something that is about to appear on the line does not show up in the yard first.
      const arriving = rank(train) === 0 && train.waited < PATIENCE && train.members[0]!.entrance;
      const length = lengthOf(train);
      if (!siding || arriving || at - length < siding.from) {
        train.parked = null;
        continue;
      }
      if (train.parked === null) {
        // Its place may still be out of reach while the others are at the far end.
        if (at - length - this.shuttle.at < siding.from) {
          at -= length + BETWEEN;
          continue;
        }
        for (const car of carsOf(train)) car.size = 0;
        train.parked = at;
      }
      this.wishes.set(train, at);
      at -= length + BETWEEN;
    }
    this.shuttle.reach = siding ? Math.max(0, at + BETWEEN - siding.from) : 0;
  }
  /** Those in the yard drive to and fro together, over what is left of the siding. */
  private readonly shuttle = new Shuttle(0, 7);
  /** Where on the siding a parked train rolls to. */
  private readonly wishes = new WeakMap<Train, number>();

  private puffs(train: Train): void {
    for (const { target } of carsOf(train)) this.puff(target.position);
  }
  private puff({ x, y, z }: THREE.Vector3): void {
    this.world.bits.puff(x, y + 0.3, z, 0.5);
  }

  private place(dt: number, move: number): void {
    const before = this.shuttle.at;
    this.shuttle.update(move);
    const rolled = this.shuttle.at - before;
    for (const train of this.trains) {
      this.close(train, dt);
      const { running } = train;
      if (running) {
        const { run, tunnels } = this.lines[train.line]!;
        this.follow(train, run.track, running.s, running.moved, dt, tunnels);
      } else if (train.parked !== null && this.siding) {
        const to = this.wishes.get(train) ?? train.parked;
        const step = clamp(to - train.parked, -1.2 * move, 1.2 * move);
        train.parked += step;
        const nose = train.parked - this.shuttle.at;
        this.follow(train, this.siding.track, nose, step - rolled, dt, null);
      } else this.away(train);
    }
  }

  /** Lets wagons roll to their places after one was added or taken away. */
  private close(train: Train, dt: number): void {
    const cars = carsOf(train);
    const places = placesOf(cars);
    cars.forEach((car, i) => {
      const wish = places[i]!;
      car.offset = Math.abs(car.offset - wish) > 0.005 ? ease(car.offset, wish, 3, dt) : wish;
    });
    if (train.running) train.running.length = lengthOf(train);
  }

  private follow(
    train: Train,
    track: Track,
    nose: number,
    moved: number,
    dt: number,
    tunnels: GuestLine['tunnels'] | null,
  ): void {
    for (const car of carsOf(train)) {
      const { vehicle, target, way } = car;
      const middle = nose - car.offset;
      const reach = vehicle.length * 0.3;
      track.sample(middle + reach, a);
      track.sample(middle - reach, b);
      pose(vehicle.object, a, b, way);
      const { position } = vehicle.object;
      target.position.set(position.x, position.y + 0.7, position.z);
      target.follow = true;
      target.radius = 0.95;
      car.size = Math.min(1, car.size + dt * 3);
      // Pops up a little too large, and then settles.
      const grown = car.size <= 0 ? 0 : car.size < 1 ? Math.sin(car.size * 2.2) * 1.12 : 1;
      vehicle.object.scale.setScalar(Math.max(0.01, grown));
      vehicle.object.visible = !(
        car.size < 0 ||
        (tunnels && isInside(tunnels, track.length, middle - reach * 1.8, middle + reach * 1.8))
      );
      if (car.delay >= 0) {
        car.delay -= dt;
        if (car.delay < 0) vehicle.hop();
      }
      vehicle.update(dt, moved * way);
    }
  }

  /** Not to be seen, but the camera may still ask where it is: at the place where it will appear. */
  private away(train: Train): void {
    const line = this.lines[train.line];
    const tunnel = line?.tunnels[0];
    if (line && tunnel) line.run.track.sample(tunnel[1], a);
    else if (this.siding) this.siding.track.sample((this.siding.from + this.siding.to) / 2, a);
    for (const { vehicle, target } of carsOf(train)) {
      vehicle.object.visible = false;
      vehicle.object.position.set(a.x, a.y + RAIL_TOP, a.z);
      target.position.set(a.x, a.y + 0.8, a.z);
      target.follow = false;
      target.radius = 0.01;
    }
  }
}

/** Length of track that a train needs for itself when a line fills up. */
const SPACE = 9;

/** From the front. The rear car of a unit goes behind its wagons. */
function carsOf(train: Train): Car[] {
  const cars = train.members.flatMap((m) => m.cars);
  if (train.members.length > 1 && train.members[0]!.cars.length > 1)
    cars.push(...cars.splice(1, 1));
  return cars;
}

/** Where the middle of each car belongs, behind the nose. */
function placesOf(cars: readonly Car[]): number[] {
  let at = 0;
  return cars.map(({ vehicle }) => {
    const middle = at + vehicle.length / 2;
    at += vehicle.length + GAP;
    return middle;
  });
}

/** Counts the room that its cars still have to roll to. */
function lengthOf(train: Train): number {
  const cars = carsOf(train);
  const places = placesOf(cars);
  return cars.reduce(
    (end, c, i) => Math.max(end, Math.max(c.offset, places[i]!) + c.vehicle.length / 2),
    0,
  );
}

function layOut(train: Train): void {
  const cars = carsOf(train);
  placesOf(cars).forEach((place, i) => (cars[i]!.offset = place));
}

function waiting(wagon: Guest): Train {
  const train: Train = {
    members: [wagon],
    line: wagon.rail.line,
    running: null,
    parked: null,
    waited: 0,
  };
  layOut(train);
  return train;
}

/** Puts a vehicle, which looks along +x, on the rails between two places. */
function pose(object: THREE.Object3D, front: Spot, back: Spot, way: 1 | -1): void {
  const dx = front.x - back.x;
  const dz = front.z - back.z;
  object.position.set(
    (front.x + back.x) / 2,
    (front.y + back.y) / 2 + RAIL_TOP,
    (front.z + back.z) / 2,
  );
  object.rotation.set(
    0,
    Math.atan2(-dz * way, dx * way),
    way * Math.atan2(front.y - back.y, Math.hypot(dx, dz)),
  );
}

/** The part of the steam railway that lies in the same hill as another line's tunnel. */
export function sharedTunnels(railway: Track, lines: GuestLines): [number, number][] {
  for (const line of [lines.sTrain, lines.metro])
    for (const [from, to] of line?.tunnels ?? []) {
      const { track } = line!.run;
      track.sample(from, a);
      track.sample(to, b);
      const near = (p: Spot) => {
        const s = railway.nearest(p.x, p.z);
        const spot = railway.sample(s, newSpot());
        return Math.hypot(spot.x - p.x, spot.z - p.z) < 5.5 ? s : null;
      };
      const [start, end] = [near(a), near(b)];
      const long =
        start === null || end === null ? 0 : (end - start + railway.length) % railway.length;
      if (long > 3 && long < 20) return [[start!, end!]];
    }
  return [];
}
