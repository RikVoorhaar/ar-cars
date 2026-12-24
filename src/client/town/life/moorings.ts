import type { CityLayout, FlatPoint } from '../layoutTypes.ts';
import type { Random } from '../random.ts';
import { HURRY } from './railRun.ts';

/** Which boats sail and which ones lie in the port, and where they go: pure maths. */
const CRUISE = 1.9;
const BACKWARDS = 1.5;
const ACCELERATE = 0.8;
/** Radians per second, and how quickly the rudder follows. */
const TURN = 0.5;
const RUDDER = 0.9;
/** Free water behind a moored boat. */
const STERN = 0.35;
const HURRY_SECONDS = 6;
/** With more than this many at sea, some come in by themselves. */
export const MOST_SAILING = 4;
/** Longest boat that fits a berth. */
export const LONGEST = 5;
/** Boats never get closer than this, from the middle line of one to that of the other. */
const APART = 2.1;
/** They steer clear of anything within this distance. */
const ROOM = 3.6;
/** Half of the width of a boat. */
const BEAM = 1.1;
/** How far ahead a skipper looks, in steps of so many seconds, and how often. */
const STEPS = 9;
const STEP = 0.6;
const THINK = 0.3;
/** Someone who cannot get where he wanted picks another place after this many seconds. */
const PATIENCE = 28;
/** And someone who cannot get into his berth tries again later. */
const STUCK = 4;
/** Where the hull is measured, as a part of the length from the middle. */
const HULL = [-0.45, -0.2, 0, 0.2, 0.45] as const;

export type BoatState = 'away' | 'moored' | 'leaving' | 'sailing' | 'coming' | 'backing';

interface Pose extends FlatPoint {
  /** Radians from +x towards +z. */
  heading: number;
}

export class Boat implements Pose {
  state: BoatState = 'away';
  /** Index of its berth, which is kept free for it while it comes in. */
  berth = -1;
  /** The middle of the boat. */
  x = 0;
  z = 0;
  heading = 0;
  /** Negative when it goes backwards. */
  speed = 0;
  turn = 0;
  /** Distance covered in the last update. */
  moved = 0;
  hurry = 0;
  goal: FlatPoint = { x: 0, z: 0 };
  /** Seconds left to get there. */
  patience = 0;
  think = 0;
  wantSpeed = 0;
  wantTurn = 0;

  constructor(readonly length: number) {}
}

/** Moves a place along a circle for some time. */
function advance(p: Pose, speed: number, turn: number, dt: number): void {
  p.heading += turn * dt;
  p.x += Math.cos(p.heading) * speed * dt;
  p.z += Math.sin(p.heading) * speed * dt;
}
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const towards = (from: number, to: number, step: number) =>
  from + Math.min(step, Math.max(-step, to - from));

/** The smallest distance between two hulls. */
function gap(a: Pose, aLength: number, b: Pose, bLength: number): number {
  const middle = Math.hypot(a.x - b.x, a.z - b.z);
  const far = middle - (aLength + bLength) * 0.45;
  if (far > ROOM) return far;
  const [ac, as, bc, bs] = [
    Math.cos(a.heading) * aLength,
    Math.sin(a.heading) * aLength,
    Math.cos(b.heading) * bLength,
    Math.sin(b.heading) * bLength,
  ];
  let best = Infinity;
  for (const i of HULL)
    for (const k of HULL) {
      const [dx, dz] = [a.x + ac * i - b.x - bc * k, a.z + as * i - b.z - bs * k];
      best = Math.min(best, dx * dx + dz * dz);
    }
  return Math.sqrt(best);
}

/** What a skipper chooses from: speed as a part of the cruising speed, and rudder. */
const CHOICES = [
  ...[-1, -0.6, -0.25, 0, 0.25, 0.6, 1].flatMap((turn) => [
    [1, turn] as const,
    [0.5, turn] as const,
  ]),
  ...[-1, 0, 1].flatMap((turn) => [[0.12, turn] as const, [-0.4, turn] as const]),
];

export class Moorings {
  readonly boats: Boat[] = [];
  /** How many boats should come in. */
  due = 0;
  private last: Boat | null = null;

  constructor(
    private readonly port: CityLayout['port'],
    private readonly random: Random = Math.random,
  ) {}

  get sailing(): number {
    return this.boats.filter((b) => b.state === 'leaving' || b.state === 'sailing').length;
  }

  add(length: number): Boat {
    const boat = new Boat(Math.min(length, LONGEST));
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
    boat.state = 'away';
    boat.berth = -1;
    boat.speed = boat.turn = 0;
  }

  /** Puts a boat in a free berth; false when there is none. */
  moor(boat: Boat): boolean {
    const berth = this.port.berths.findIndex((_, i) => this.isFree(i));
    if (berth < 0) return false;
    boat.berth = berth;
    boat.state = 'moored';
    boat.x = this.restX(boat);
    boat.z = this.port.berths[berth]!.z;
    boat.heading = boat.speed = boat.turn = 0;
    return true;
  }

  /** Puts a boat at sea, as far as possible from the others; false when it is full. */
  launch(boat: Boat): boolean {
    let best = 5;
    let found = false;
    for (let i = 0; i < 60; i++) {
      const place = this.somewhere();
      const spare = Math.min(
        ...this.boats
          .filter((b) => b !== boat && b.state !== 'away')
          .map((b) => Math.hypot(b.x - place.x, b.z - place.z)),
        1000 + this.random(),
      );
      if (spare <= best) continue;
      best = spare;
      found = true;
      boat.x = place.x;
      boat.z = place.z;
    }
    if (!found) return false;
    boat.state = 'sailing';
    boat.berth = -1;
    boat.heading = this.random() * Math.PI * 2;
    boat.speed = CRUISE / 2;
    boat.turn = 0;
    this.wander(boat);
    return true;
  }

  /** Sets sail, or sails faster. With `swap` another one comes in for it. True when it sets off. */
  tap(boat: Boat, swap = true): boolean {
    boat.hurry = HURRY_SECONDS;
    // Halfway back into the port it may change its mind.
    const inside = boat.state === 'backing' && boat.x < this.port.gate - 4;
    if (boat.state !== 'moored' && !inside) return false;
    if (swap) this.due++;
    boat.state = 'leaving';
    this.last = boat;
    return true;
  }

  update(dt: number): void {
    for (const boat of this.boats) {
      const { state } = boat;
      if (boat.hurry > 0) boat.hurry -= dt;
      boat.moved = 0;
      if (state === 'sailing' || state === 'coming') this.sail(boat, dt);
      else if (state === 'backing') this.back(boat, dt);
      else if (state === 'leaving') this.leave(boat, dt);
    }
    if (this.due > 0 || this.sailing > MOST_SAILING) this.invite();
  }

  private isFree(berth: number): boolean {
    return !this.boats.some((b) => b.berth === berth);
  }
  /** Nobody is in front of it, such as the one that just left. */
  private isOpen(berth: number): boolean {
    const { berths, gate } = this.port;
    return !this.boats.some(
      (b) =>
        b.state === 'sailing' && b.x < gate + 1 && Math.abs(b.z - berths[berth]!.z) < LONGEST - 1,
    );
  }
  /** Someone else is in the way, so it goes back to sea and comes in later. */
  private giveUp(boat: Boat): void {
    boat.state = 'sailing';
    boat.berth = -1;
    this.due++;
    this.last = boat;
    this.wander(boat);
  }
  private restX(boat: Boat): number {
    return this.port.quay + STERN + boat.length / 2;
  }

  /** How far a place is outside the water where boats roam. */
  private outside(x: number, z: number): number {
    const { minX, maxX, minZ, maxZ } = this.port.roam;
    return Math.max(0, minX - x, x - maxX, minZ - z, z - maxZ);
  }

  private somewhere(): FlatPoint {
    const { minX, maxX, minZ, maxZ } = this.port.roam;
    for (;;) {
      const x = minX + this.random() * (maxX - minX);
      const z = minZ + this.random() * (maxZ - minZ);
      if (this.port.rocks.every((r) => Math.hypot(r.x - x, r.z - z) > r.r + 3)) return { x, z };
    }
  }

  private wander(boat: Boat): void {
    boat.patience = PATIENCE;
    boat.think = 0;
    // Preferably a real trip.
    for (let i = 0; i < 8; i++) {
      boat.goal = this.somewhere();
      if (Math.hypot(boat.goal.x - boat.x, boat.goal.z - boat.z) > 12) return;
    }
  }

  /** Moves it, unless that would be too close to another boat. */
  private go(boat: Boat, next: Pose): boolean {
    for (const other of this.boats) {
      if (other === boat || other.state === 'away') continue;
      const after = gap(next, boat.length, other, other.length);
      if (after < APART && after < gap(boat, boat.length, other, other.length)) {
        boat.speed = boat.turn = 0;
        boat.think = 0;
        return false;
      }
    }
    boat.x = next.x;
    boat.z = next.z;
    boat.heading = next.heading;
    return true;
  }

  private sail(boat: Boat, dt: number): void {
    const away = Math.hypot(boat.goal.x - boat.x, boat.goal.z - boat.z);
    if (boat.state === 'coming') {
      if (away < 2.4) {
        boat.state = 'backing';
        boat.patience = STUCK;
        return;
      }
      boat.patience -= dt;
      if (boat.patience < 0) return this.giveUp(boat);
    } else {
      boat.patience -= dt;
      if (away < 3 || boat.patience < 0) this.wander(boat);
    }
    boat.think -= dt;
    if (boat.think <= 0) this.decide(boat);
    const pace = boat.hurry > 0 && boat.wantSpeed > 0 ? HURRY : 1;
    boat.speed = towards(boat.speed, boat.wantSpeed * pace, ACCELERATE * pace * dt);
    boat.turn = towards(boat.turn, boat.wantTurn, RUDDER * dt);
    const next = { x: boat.x, z: boat.z, heading: boat.heading };
    advance(next, boat.speed, boat.turn, dt);
    if (this.go(boat, next)) boat.moved = boat.speed * dt;
  }

  /** Tries out some ways to go on, and picks the one that ends best. */
  private decide(boat: Boat): void {
    boat.think = THINK * (0.8 + this.random() * 0.4);
    const cruise = CRUISE * (boat.hurry > 0 ? HURRY : 1);
    const reach = cruise * STEPS * STEP * 2 + LONGEST + ROOM;
    // Where the others will be if they go on like this.
    const others = this.boats
      .filter((b) => b !== boat && b.state !== 'away')
      .filter((b) => Math.hypot(b.x - boat.x, b.z - boat.z) < reach)
      .map((b) => {
        const at = { x: b.x, z: b.z, heading: b.heading };
        const poses = Array.from({ length: STEPS }, () => {
          advance(at, b.speed, b.turn, STEP);
          return { ...at };
        });
        return { poses, length: b.length };
      });
    // Someone who comes in needs the water in front of its berth.
    const rocks = [
      ...this.port.rocks,
      ...this.boats
        .filter((b) => b !== boat && (b.state === 'coming' || b.state === 'backing'))
        .map((b) => ({ ...b.goal, r: 2.6 })),
    ];
    const { goal } = boat;
    const coming = boat.state === 'coming';
    let best = Infinity;
    for (const [part, rudder] of CHOICES) {
      const speed = part * (part > 0.4 ? cruise : CRUISE);
      const turn = rudder * TURN;
      const at = { x: boat.x, z: boat.z, heading: boat.heading };
      // Going on as before is a little better, so that nobody wavers.
      let cost = Math.abs(turn - boat.turn) * 0.8;
      let nearest = Infinity;
      for (let i = 0; i < STEPS && cost < best; i++) {
        advance(at, speed, turn, STEP);
        const soon = 1 - i / (STEPS + 2);
        cost += this.outside(at.x, at.z) * 2;
        nearest = Math.min(nearest, Math.hypot(goal.x - at.x, goal.z - at.z) + i * 0.15);
        for (const rock of rocks)
          for (const k of HULL) {
            const d =
              Math.hypot(
                at.x + Math.cos(at.heading) * boat.length * k - rock.x,
                at.z + Math.sin(at.heading) * boat.length * k - rock.z,
              ) -
              rock.r -
              BEAM;
            if (d < 1) cost += (1 - d) * 3 * soon;
            if (d < 0) cost += (4 - d * 20) * soon;
          }
        for (const { poses, length } of others) {
          const d = gap(at, boat.length, poses[i]!, length);
          if (d < ROOM) cost += (ROOM - d) * 4 * soon;
          if (d < APART + 0.3) cost += 60 * soon;
        }
      }
      cost += nearest;
      if (nearest > 3) {
        const off = Math.atan2(goal.z - at.z, goal.x - at.x) - at.heading;
        cost += Math.abs(wrap(off)) * (coming ? 1 : 1.6);
      }
      if (cost >= best) continue;
      best = cost;
      boat.wantSpeed = speed / (part > 0.4 && boat.hurry > 0 ? HURRY : 1);
      boat.wantTurn = turn;
    }
  }

  /** Straight ahead until it is past the jetties. */
  private leave(boat: Boat, dt: number): void {
    const pace = boat.hurry > 0 ? HURRY : 1;
    boat.speed = towards(boat.speed, CRUISE * pace, ACCELERATE * 1.5 * dt);
    const next = { x: boat.x + boat.speed * dt, z: boat.z, heading: 0 };
    if (this.go(boat, next)) boat.moved = boat.speed * dt;
    if (boat.x - boat.length / 2 < this.port.jetty + 0.3) return;
    boat.berth = -1;
    boat.state = 'sailing';
    this.wander(boat);
  }

  /** Turns around in front of its berth and goes in backwards, with the bow to the sea. */
  private back(boat: Boat, dt: number): void {
    const { z } = this.port.berths[boat.berth]!;
    const pace = boat.hurry > 0 ? 1.4 : 1;
    const next = { x: boat.x, z: boat.z, heading: wrap(boat.heading) };
    const straight = Math.abs(next.heading) < 0.02 && Math.abs(next.z - z) < 0.03;
    if (straight) {
      next.heading = 0;
      next.z = z;
      const room = boat.x - this.restX(boat);
      const want = -Math.min(BACKWARDS * pace, Math.sqrt(2 * 0.5 * Math.max(0, room)) + 0.05);
      boat.speed = Math.max(want, boat.speed - ACCELERATE * dt);
      next.x = Math.max(this.restX(boat), boat.x + boat.speed * dt);
      boat.turn = 0;
    } else {
      // It glides on a little while it turns.
      boat.speed = towards(boat.speed, 0, ACCELERATE * dt);
      const want = Math.max(-TURN, Math.min(TURN, -next.heading * 1.5)) * pace;
      boat.turn = towards(boat.turn, want, RUDDER * dt);
      advance(next, boat.speed, boat.turn, dt);
      if (Math.abs(next.heading) < 0.01) next.heading = 0;
      if (boat.speed < 0.6) {
        const [dx, dz] = [this.port.gate - next.x, z - next.z];
        const step = Math.min(1, (0.6 * dt) / Math.max(1e-6, Math.hypot(dx, dz)));
        next.x += dx * step;
        next.z += dz * step;
      }
    }
    const before = boat.x;
    if (this.go(boat, next)) boat.moved = straight ? boat.x - before : boat.speed * dt;
    else if ((boat.patience -= dt) < 0 && boat.x > this.port.gate - 2) return this.giveUp(boat);
    if (!straight || boat.x > this.restX(boat) + 1e-3) return;
    boat.speed = 0;
    boat.state = 'moored';
  }

  /** Lets the boat that is nearest to a free berth come in, at most two at a time. */
  private invite(): void {
    const arriving = this.boats.filter((b) => b.state === 'coming' || b.state === 'backing');
    if (arriving.length > 1) return;
    const sailing = this.boats.filter((b) => b.state === 'sailing');
    let best = Infinity;
    let chosen: Boat | null = null;
    let to = -1;
    for (const boat of sailing) {
      if (boat === this.last && sailing.length > 1) continue;
      this.port.berths.forEach(({ z }, i) => {
        const d = Math.hypot(boat.x - this.port.gate, boat.z - z);
        if (d >= best || !this.isFree(i) || !this.isOpen(i)) return;
        // Two that turn around side by side would touch.
        if (arriving.some((b) => Math.abs(b.berth - i) < 2)) return;
        best = d;
        chosen = boat;
        to = i;
      });
    }
    if (!chosen) return;
    const boat: Boat = chosen;
    boat.state = 'coming';
    boat.berth = to;
    boat.goal = { x: this.port.gate, z: this.port.berths[to]!.z };
    boat.think = 0;
    boat.patience = PATIENCE * 1.5;
    if (this.due > 0) this.due--;
  }
}
