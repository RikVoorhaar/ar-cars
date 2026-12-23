import * as THREE from 'three';
import {
  ease,
  easeAngle,
  Hop,
  newVector,
  openPlot,
  PALETTE,
  smoothstep,
  TO_CAMERA,
} from './common.ts';
import type { Actor, World } from './common.ts';
import { Person, randomLook } from './person.ts';
import { sculpt } from './sculpt.ts';

export type FlightPhase = 'parked' | 'starting' | 'rising' | 'cruising' | 'landing' | 'stopping';
const TIME = { starting: 0.9, rising: 2.6, landing: 3.4, stopping: 1.4 } as const;
const CRUISE_SPEED = 4.6;

/** Height that clears everything in town. */
const CLEARANCE = 2.4;

/**
 * Where the helicopter is, without any drawing: from its pad up into the air, once around the
 * town and back down, always in one smooth line.
 */
export class HelicopterFlight {
  phase: FlightPhase = 'parked';
  x: number;
  y: number;
  z: number;
  heading = 0;
  pitch = 0;
  roll = 0;
  /** 0 is standing still, 1 is flying. */
  rotor = 0;
  private t = 0;
  /** Seconds that it still flies faster. */
  private hurry = 0;
  private readonly top: number;
  private readonly lap: number;
  /** Where on the ellipse it joins and leaves. */
  private readonly start: number;

  /** `round` is the ellipse to fly; the pad is anywhere. */
  constructor(
    private readonly pad: { x: number; y: number; z: number; heading: number },
    private readonly round: { x: number; z: number; rx: number; rz: number },
    highest: number,
  ) {
    this.x = pad.x;
    this.y = pad.y;
    this.z = pad.z;
    this.heading = pad.heading;
    this.top = highest + CLEARANCE;
    const { rx, rz } = round;
    this.lap = Math.PI * (3 * (rx + rz) - Math.sqrt((3 * rx + rz) * (rx + 3 * rz)));
    // It leaves for the point of the ellipse that is nearest to the pad.
    this.start = Math.atan2((pad.z - round.z) / rz, (pad.x - round.x) / rx);
  }

  /** Returns false if it is already on its way; it then goes faster for a while. */
  launch(): boolean {
    this.hurry = 6;
    if (this.phase === 'cruising' || this.phase === 'rising' || this.phase === 'starting')
      return false;
    if (this.phase === 'landing') {
      // Change of plan: up again from where it is.
      this.phase = 'rising';
      this.t = (1 - this.t / TIME.landing) * TIME.rising;
      return true;
    }
    this.phase = 'starting';
    this.t = this.rotor * TIME.starting;
    return true;
  }

  update(dt: number): void {
    // Long gaps (the app was in the background) are walked through in steps.
    for (let left = Math.min(dt, 60); left > 1e-9; left -= 0.1) this.step(Math.min(0.1, left));
  }

  private step(dt: number): void {
    if (this.hurry > 0) this.hurry -= dt;
    this.t += dt * (this.phase === 'cruising' && this.hurry > 0 ? 1.9 : 1);
    const { pad, round } = this;
    const ex = round.x + Math.cos(this.start) * round.rx;
    const ez = round.z + Math.sin(this.start) * round.rz;
    const out = Math.atan2(-Math.sin(this.start) * round.rx, Math.cos(this.start) * round.rz);
    switch (this.phase) {
      case 'parked':
        this.rotor = ease(this.rotor, 0, 2, dt);
        this.t = 0;
        break;
      case 'starting':
        this.rotor = Math.min(1, this.t / TIME.starting);
        if (this.t >= TIME.starting) this.go('rising');
        break;
      case 'rising':
      case 'landing': {
        this.rotor = 1;
        const total = TIME[this.phase];
        const t = Math.min(1, this.t / total);
        const u = this.phase === 'rising' ? t : 1 - t;
        // Straight up first, sideways later.
        const lift = smoothstep(u * 1.35);
        const across = smoothstep((u - 0.3) / 0.7);
        this.x = pad.x + (ex - pad.x) * across;
        this.z = pad.z + (ez - pad.z) * across;
        this.y = pad.y + (this.top - pad.y) * lift;
        const want = u > 0.35 ? out : pad.heading;
        this.heading = easeAngle(this.heading, want, 2.4, dt);
        this.pitch = ease(this.pitch, this.phase === 'rising' ? 0.12 : -0.08, 3, dt);
        this.roll = ease(this.roll, 0, 3, dt);
        if (t >= 1) {
          this.go(this.phase === 'rising' ? 'cruising' : 'stopping');
        }
        break;
      }
      case 'cruising': {
        const total = this.lap / CRUISE_SPEED;
        // Gently away and gently back to a stop above the pad's side.
        const u = Math.min(1, this.t / total);
        const a = this.start + (u * 0.75 + smoothstep(u) * 0.25) * Math.PI * 2;
        this.x = round.x + Math.cos(a) * round.rx;
        this.z = round.z + Math.sin(a) * round.rz;
        this.y = this.top + Math.sin(this.t * 0.9) * 0.25;
        this.heading = easeAngle(
          this.heading,
          Math.atan2(-Math.sin(a) * round.rx, Math.cos(a) * round.rz),
          4,
          dt,
        );
        this.pitch = ease(this.pitch, 0.2, 2, dt);
        this.roll = ease(this.roll, -0.16, 2, dt);
        if (u >= 1) this.go('landing');
        break;
      }
      case 'stopping':
        this.x = pad.x;
        this.y = pad.y;
        this.z = pad.z;
        this.heading = easeAngle(this.heading, pad.heading, 5, dt);
        this.pitch = ease(this.pitch, 0, 6, dt);
        this.roll = ease(this.roll, 0, 6, dt);
        this.rotor = Math.max(0, 1 - this.t / TIME.stopping);
        if (this.t >= TIME.stopping) this.go('parked');
        break;
    }
  }

  private go(phase: FlightPhase): void {
    this.phase = phase;
    this.t = 0;
  }
}

/** A helicopter that makes a round over the town when tapped. */
export function createHelipad(world: World): Actor {
  const { stage, bits, random, layout } = world;
  const { root, width: w, depth: d, near: n } = openPlot(world, layout.sites.helipad);
  const spot = newVector();
  const R = Math.min(w, d) * 0.4;

  const pad = sculpt()
    .tube(R, R + 0.05, 0.08, 0x76809a, 0, 0.04, 0, undefined, 28)
    .add(ringFlat(R * 0.74, R * 0.86), PALETTE.yellow, 0, 0.088, 0)
    .add(starFlat(R * 0.5), 0xffffff, 0, 0.088, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    pad.ball(
      0.07,
      i % 2 ? PALETTE.red : PALETTE.white,
      Math.cos(a) * R * 0.95,
      0.1,
      Math.sin(a) * R * 0.95,
      undefined,
      6,
    );
  }
  pad.bar([-n * w * 0.42, 0, -d * 0.42], [-n * w * 0.42, 1.7, -d * 0.42], 0.045, 0xffffff, 6);
  stage.part(pad, { parent: root, shadow: true }).fix();
  const sock = sculpt();
  for (let i = 0; i < 4; i++)
    sock.tube(
      0.13 - i * 0.018,
      0.145 - i * 0.018,
      0.2,
      i % 2 ? 0xffffff : PALETTE.orange,
      0,
      0,
      0.12 + i * 0.2,
      [-Math.PI / 2, 0, 0],
      7,
      true,
    );
  const windsock = stage.part(sock, { parent: root }).at(-n * w * 0.42, 1.62, -d * 0.42);

  const craft = stage.part(null).at(root.x, root.y + 0.08, root.z);
  stage.part(
    sculpt()
      .ball(0.44, PALETTE.red, 0, 0.72, 0.05, [0.95, 0.95, 1.35], 12)
      .ball(0.36, 0xa8e6ff, 0, 0.78, 0.34, [0.95, 0.9, 1], 10)
      .bar([0, 0.82, -0.4], [0, 0.95, -1.35], 0.085, PALETTE.red, 7)
      .box(0.06, 0.45, 0.24, PALETTE.yellow, 0, 1.12, -1.36, [-0.3, 0, 0])
      .box(0.5, 0.05, 0.16, PALETTE.yellow, 0, 0.95, -1.2)
      .ring(0.43, 0.035, PALETTE.yellow, 0, 0.72, -0.08, undefined, 18)
      .tube(0.07, 0.1, 0.25, 0x5b6170, 0, 1.2, 0.0, undefined, 7)
      .eyes(0.15, 0.76, 0.66, 0.18)
      .bar([-0.32, 0.1, -0.5], [-0.32, 0.1, 0.65], 0.04, 0x5b6170, 5)
      .bar([0.32, 0.1, -0.5], [0.32, 0.1, 0.65], 0.04, 0x5b6170, 5)
      .bar([-0.32, 0.1, -0.2], [-0.2, 0.45, -0.15], 0.03, 0x5b6170, 4)
      .bar([0.32, 0.1, -0.2], [0.2, 0.45, -0.15], 0.03, 0x5b6170, 4)
      .bar([-0.32, 0.1, 0.35], [-0.2, 0.45, 0.3], 0.03, 0x5b6170, 4)
      .bar([0.32, 0.1, 0.35], [0.2, 0.45, 0.3], 0.03, 0x5b6170, 4),
    { parent: craft, shadow: true },
  );
  const blades = stage
    .part(
      sculpt()
        .box(2.7, 0.03, 0.17, 0x4c5160)
        .box(0.17, 0.03, 2.7, 0x4c5160)
        .box(0.28, 0.034, 0.17, PALETTE.yellow, 1.22, 0, 0)
        .box(0.28, 0.034, 0.17, PALETTE.yellow, -1.22, 0, 0)
        .box(0.17, 0.034, 0.28, PALETTE.yellow, 0, 0, 1.22)
        .box(0.17, 0.034, 0.28, PALETTE.yellow, 0, 0, -1.22)
        .ball(0.1, PALETTE.yellow, 0, 0.03, 0, undefined, 6),
      { parent: craft, shadow: true },
    )
    .at(0, 1.35, 0);
  const tail = stage
    .part(sculpt().box(0.03, 0.55, 0.08, 0x4c5160).box(0.03, 0.08, 0.55, 0x4c5160), {
      parent: craft,
    })
    .at(0.1, 1.1, -1.38);

  const { bounds } = layout;
  const highest = layout.buildings.reduce((m, b) => Math.max(m, b.height), 0);
  const flight = new HelicopterFlight(
    { x: root.x, y: root.y + 0.08, z: root.z, heading: root.ry + 0.95 },
    {
      x: (bounds.minX + bounds.maxX) / 2 + 3,
      z: (bounds.minZ + bounds.maxZ) / 2 + 3,
      rx: (bounds.maxX - bounds.minX) * 0.27,
      rz: (bounds.maxZ - bounds.minZ) * 0.25,
    },
    highest,
  );
  let spin = 0;
  let trick = 0;
  const hop = new Hop(2);
  world.tappable(craft, 0.8, 0.9, () => {
    world.play('helicopter', 'helicopter');
    if (flight.launch()) {
      hop.bounce(0.6);
      for (let i = 0; i < 5; i++) bits.puff(craft.x, craft.y + 0.1, craft.z, 0.35, 0xffffff, 1.3);
    } else {
      // In the air it does a pirouette.
      if (trick <= 0) trick = 1;
      craft.locate(spot, 0, 1.2, 0);
      bits.heart(spot.x, spot.y, spot.z, 2);
    }
  });

  const mechanic = new Person(
    world,
    {
      ...randomLook(random, false),
      hat: 'cap',
      hatColor: PALETTE.red,
      top: PALETTE.orange,
      dress: false,
    },
    root,
  );
  mechanic.root.at(n * w * 0.4, 0, d * 0.36);
  world.tappable(mechanic.root, 0.55, 0.35, () => {
    mechanic.cheer();
    world.play('hello', 'mechanic');
  });

  return {
    update(dt, time) {
      flight.update(dt);
      hop.update(dt);
      if (trick > 0) trick = Math.max(0, trick - dt * 0.9);
      craft.at(flight.x, flight.y + hop.y, flight.z);
      craft.turn(flight.pitch, flight.heading + smoothstep(1 - trick) * Math.PI * 2, flight.roll);
      spin = (spin + dt * (1.2 + flight.rotor * 24)) % (Math.PI * 2);
      blades.ry = spin;
      tail.rx = spin * 2;
      windsock.ry = 0.9 - root.ry + Math.sin(time * 0.8) * 0.3;
      windsock.rx = 0.15 + Math.sin(time * 3) * 0.08 - flight.rotor * 0.15;
      mechanic.walk(dt, 0, TO_CAMERA - root.ry - (flight.phase === 'parked' ? 0.7 : 0));
      if (flight.phase === 'rising' && mechanic.cheering <= 0) mechanic.cheering = 0.5;
    },
  };
}

const ringFlat = (inner: number, outer: number) =>
  new THREE.RingGeometry(inner, outer, 28).rotateX(-Math.PI / 2);

function starFlat(r: number): THREE.BufferGeometry {
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const q = i % 2 ? r * 0.5 : r;
    if (i === 0) star.moveTo(Math.cos(a) * q, Math.sin(a) * q);
    else star.lineTo(Math.cos(a) * q, Math.sin(a) * q);
  }
  return new THREE.ShapeGeometry(star).rotateX(-Math.PI / 2);
}
