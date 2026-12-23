import * as THREE from 'three';
import type { Vehicle } from '../../vehicle/types.ts';
import type { Boats, TapTarget } from '../layoutTypes.ts';
import { clamp, ease, Hop, newVector, type Actor, type World } from './common.ts';
import { Moorings, type Boat } from './moorings.ts';
import { sculpt } from './sculpt.ts';
import { newSpot, Track } from './track.ts';

/** More boats than this do not fit; the oldest ones stay away then. */
export const MOST_BOATS = 10;
/** At sea when the town opens. */
const AT_SEA = 2;
/** A new boat shows itself in the port for this long. */
const SHOW = 2.5;

interface Resident {
  id: string;
  vehicle: Vehicle;
  boat: Boat;
  target: TapTarget;
  onTap: () => void;
  order: number;
  /** Seconds until a new boat sets sail. */
  show: number;
  entrance: boolean;
  size: number;
  /** Rocks after a tap. */
  sway: number;
  wake: number;
  phase: number;
}

const a = newSpot();
const b = newSpot();
const spot = newVector();

/** Boats from drawings, moored along the quay or sailing around the island. */
export class Port implements Boats, Actor {
  readonly object = new THREE.Group();
  readonly moorings: Moorings;
  private readonly boats = new Map<string, Resident>();
  private next = 0;
  private retry = 0;

  constructor(
    private readonly world: Pick<World, 'bits' | 'effects' | 'layout'>,
    /** Shared with the rest of the life in the city. */
    private readonly targets: TapTarget[],
  ) {
    this.moorings = new Moorings(world.layout.port);
  }

  add(
    id: string,
    vehicle: Vehicle,
    { entrance, onTap }: { entrance: boolean; onTap: () => void },
  ): void {
    this.remove(id);
    vehicle.object.rotation.order = 'YXZ';
    vehicle.object.visible = false;
    this.object.add(vehicle.object);
    const resident: Resident = {
      id,
      vehicle,
      boat: this.moorings.add(vehicle.length),
      target: { position: new THREE.Vector3(), radius: 1.5, follow: true, tap: () => this.tap(id) },
      onTap,
      order: this.next++,
      show: 0,
      entrance,
      size: 0,
      sway: 0,
      wake: 0,
      phase: this.next * 1.7,
    };
    this.targets.push(resident.target);
    this.boats.set(id, resident);
    this.settle();
    this.place(resident, 0, 0);
  }

  remove(id: string): void {
    const resident = this.boats.get(id);
    if (!resident) return;
    this.boats.delete(id);
    this.targets.splice(this.targets.indexOf(resident.target), 1);
    this.moorings.remove(resident.boat);
    resident.vehicle.object.removeFromParent();
    resident.vehicle.dispose();
  }

  locate(id: string): THREE.Vector3 | null {
    return this.boats.get(id)?.target.position ?? null;
  }

  update(dt: number, time: number): void {
    if (this.boats.size === 0) return;
    this.retry -= dt;
    if (this.retry <= 0) {
      this.retry = 0.7;
      this.settle();
    }
    this.moorings.update(dt);
    for (const resident of this.boats.values()) {
      if (resident.show > 0) {
        resident.show -= dt;
        if (resident.show <= 0) this.moorings.tap(resident.boat, false);
      }
      this.place(resident, dt, time);
    }
  }

  dispose(): void {
    for (const id of [...this.boats.keys()]) this.remove(id);
  }

  private tap(id: string): void {
    const resident = this.boats.get(id);
    if (!resident) return;
    resident.onTap();
    resident.vehicle.hop();
    resident.sway = 1.6;
    // A new boat was about to leave anyway, without another one that takes its place.
    this.moorings.tap(resident.boat, resident.show <= 0);
    resident.show = 0;
    const { x, y, z } = resident.target.position;
    const { bits } = this.world;
    for (let i = 0; i < 6; i++) {
      const t = (i / 6) * Math.PI * 2;
      bits.splash(x + Math.cos(t) * 1.2, y - 0.7, z + Math.sin(t) * 1.2, 2, 2.2, 0.6, 0xffffff);
    }
    bits.heart(x, y + 1, z, 3);
  }

  /** Finds a place for every boat, the newest ones first. */
  private settle(): void {
    const { moorings } = this;
    const all = [...this.boats.values()].sort((p, q) => q.order - p.order);
    for (const resident of all.slice(MOST_BOATS))
      if (resident.boat.state !== 'away') moorings.withdraw(resident.boat);
    for (const resident of all.slice(0, MOST_BOATS)) {
      const { boat, entrance } = resident;
      if (boat.state !== 'away') continue;
      const placed =
        !entrance && moorings.sailing < AT_SEA
          ? moorings.launch(boat) || moorings.moor(boat)
          : moorings.moor(boat) || moorings.launch(boat);
      if (!placed) continue;
      resident.size = 0;
      if (!entrance) continue;
      resident.entrance = false;
      if (boat.berth) resident.show = SHOW;
      boat.sample(boat.nose - boat.length / 2, a);
      this.world.effects.confetti(new THREE.Vector3(a.x, a.y + 2.2, a.z));
      this.world.bits.splash(a.x, a.y, a.z, 14, 3.4, 1.4, 0xffffff);
    }
  }

  private place(resident: Resident, dt: number, time: number): void {
    const { boat, vehicle, target } = resident;
    const { object } = vehicle;
    if (boat.state === 'away') {
      object.visible = false;
      target.radius = 0.01;
      target.follow = false;
      this.moorings.berths[0]!.track.sample(3, a);
      target.position.set(a.x, a.y, a.z);
      return;
    }
    const middle = boat.nose - boat.length / 2;
    const reach = boat.length * 0.3;
    boat.sample(middle + reach, a);
    boat.sample(middle - reach, b);
    const t = time + resident.phase;
    const pace = clamp(boat.speed / 2.1, 0, 1.8);
    if (resident.sway > 0) resident.sway -= dt;
    const sway = Math.max(0, resident.sway);
    object.visible = true;
    object.position.set(
      (a.x + b.x) / 2,
      (a.y + b.y) / 2 + Math.sin(t * 1.5) * 0.04,
      (a.z + b.z) / 2,
    );
    object.rotation.set(
      Math.sin(t * 1.2) * 0.035 + Math.sin(sway * 9) * 0.09 * sway,
      Math.atan2(b.z - a.z, a.x - b.x),
      Math.sin(t * 0.9) * 0.018 + (boat.state === 'backing' ? 0 : pace * 0.025),
    );
    resident.size = Math.min(1, resident.size + dt * 2.5);
    const grown = resident.size < 1 ? Math.sin(resident.size * 2.2) * 1.12 : 1;
    object.scale.setScalar(Math.max(0.01, grown));
    vehicle.update(dt, boat.moved);
    target.position.set(object.position.x, object.position.y + 0.8, object.position.z);
    target.radius = 1.5;
    target.follow = true;
    // White water behind it.
    resident.wake -= dt * pace;
    if (resident.wake > 0 || pace < 0.2) return;
    resident.wake = 0.3;
    boat.sample(boat.nose - (boat.state === 'backing' ? 0 : boat.length), a);
    this.world.bits.splash(a.x, a.y + 0.05, a.z, 2, 0.9 + pace * 0.5, 0.6, 0xffffff);
  }
}

/** A dolphin that swims around the island, and jumps when it feels like it. */
export function createDolphin(world: World): Actor {
  const { stage, bits, layout } = world;
  const { lane } = layout.port;
  const box = new THREE.Box3().setFromPoints(lane.map((p) => new THREE.Vector3(p.x, p.y, p.z)));
  const { x, y, z } = box.getCenter(new THREE.Vector3());
  const [rx, rz] = [(box.max.x - box.min.x) / 2 - 2.2, (box.max.z - box.min.z) / 2 - 5];
  const round = new Track(
    Array.from({ length: 40 }, (_, i) => {
      const t = (i / 40) * Math.PI * 2;
      return { x: x + Math.cos(t) * rx, y, z: z + Math.sin(t) * rz };
    }),
    true,
  );
  const root = stage.part(null);
  const body = stage.part(
    sculpt()
      .ball(0.4, 0x5b9fe0, 0, 0, 0, [0.85, 0.9, 2.1], 10)
      .ball(0.34, 0xe9f5ff, 0, -0.11, 0.14, [0.85, 0.8, 1.9], 8)
      .ball(0.13, 0x5b9fe0, 0, -0.02, 0.92, [0.8, 0.6, 1.7], 7)
      .bar([0, 0.25, -0.05], [0, 0.6, -0.25], 0.09, 0x4889c9, 6)
      .bar([0, 0, -0.7], [0, 0.12, -1.1], 0.12, 0x5b9fe0, 6)
      .ball(0.2, 0x4889c9, -0.2, 0.14, -1.16, [1.2, 0.3, 0.7], 6)
      .ball(0.2, 0x4889c9, 0.2, 0.14, -1.16, [1.2, 0.3, 0.7], 6)
      .ball(0.18, 0x4889c9, -0.4, -0.12, 0.2, [1.2, 0.3, 0.7], 6)
      .ball(0.18, 0x4889c9, 0.4, -0.12, 0.2, [1.2, 0.3, 0.7], 6)
      .eyes(0.1, 0.15, 0.62, 0.22),
    { parent: root, shadow: true },
  );
  const place = newSpot();
  const hop = new Hop(1);
  let s = 0;
  let jump = -1;
  let rest = 5;
  let speed = 1.2;
  world.tappable(root, 0.3, 1.1, () => {
    if (jump < 0) jump = 0;
    rest = 0;
    world.play('whee', 'dolphin');
    hop.bounce(0.3);
    root.locate(spot, 0, 0.8, 0);
    bits.heart(spot.x, spot.y, spot.z, 3);
  }).follow = true;
  return {
    update(dt, time) {
      speed = ease(speed, jump >= 0 ? 3 : 1.2, 3, dt);
      s += speed * dt;
      round.sample(s, place);
      const splash = () => bits.splash(place.x, y, place.z, 9, 2.8, 1, 0xffffff);
      if (jump < 0) {
        rest -= dt;
        if (rest <= 0) {
          jump = 0;
          splash();
        }
      } else {
        jump += dt / 1.1;
        if (jump >= 1) {
          jump = -1;
          rest = 3 + (s % 4);
          splash();
        }
      }
      const t = Math.max(0, jump);
      root.at(place.x, y - 0.12 + Math.sin(t * Math.PI) * 1.7, place.z);
      root.ry = Math.atan2(place.tx, place.tz);
      const tilt = jump >= 0 ? -Math.cos(t * Math.PI) * 0.9 : Math.sin(time * 2) * 0.12;
      root.rx = ease(root.rx, tilt, 9, dt);
      body.y = 0;
      body.rz = Math.sin(time * 1.6) * 0.1;
    },
  };
}
