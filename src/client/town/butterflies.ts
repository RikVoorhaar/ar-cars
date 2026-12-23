import * as THREE from 'three';
import type { SolidPoint, TapTarget } from './layoutTypes.ts';

/** How many hide at once, and how many make a full collection. */
const HIDING = 9;
export const COLLECTION = 10;
/** A full collection makes all cars race around this long, in seconds. */
export const CELEBRATION = 10;
/** A found butterfly hides somewhere else after this many seconds. */
const BACK_AFTER = 4;
/** New ones hide at least this far from the others and from where the last one was found. */
const APART = 9;
const FLY_AWAY = 1.6;
const SIZE = 0.85;

export const BUTTERFLY_COLORS = [
  '#ff5da2',
  '#3d8bfd',
  '#ffb02e',
  '#9b5de5',
  '#22c3a6',
  '#ff6b4a',
] as const;

interface Butterfly {
  perch: number;
  color: number;
  turn: number;
  phase: number;
  /** Seconds since it was found, or -1 while it hides. */
  gone: number;
  /** Seconds since it settled here. */
  here: number;
  target: TapTarget;
}

/**
 * Butterflies that hide on perches all over the city. Finding one makes it fly off, and another
 * one hides somewhere else, so there is always something to look for.
 */
export class Butterflies {
  readonly object = new THREE.Group();
  readonly targets: TapTarget[];
  private readonly all: Butterfly[] = [];
  private readonly wings: [THREE.InstancedMesh, THREE.InstancedMesh];
  private readonly bodies: THREE.InstancedMesh;
  private readonly root = new THREE.Object3D();
  private readonly wing = new THREE.Object3D();
  private time = 0;

  constructor(
    private readonly perches: readonly SolidPoint[],
    /** Called with where it was and its color, an index into BUTTERFLY_COLORS. */
    private readonly onFound: (at: THREE.Vector3, color: number) => void,
    private readonly random: () => number = Math.random,
  ) {
    const count = Math.min(HIDING, Math.floor(perches.length / 2));
    const wingMaterial = new THREE.MeshBasicMaterial({
      side: THREE.DoubleSide,
      vertexColors: true,
    });
    const makeWings = (side: 1 | -1) =>
      new THREE.InstancedMesh(wingGeometry(side), wingMaterial, Math.max(1, count));
    this.wings = [makeWings(1), makeWings(-1)];
    this.bodies = new THREE.InstancedMesh(
      new THREE.CapsuleGeometry(0.05, 0.36, 3, 6).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x3a2b4d }),
      Math.max(1, count),
    );
    for (const mesh of [...this.wings, this.bodies]) {
      mesh.count = count;
      mesh.frustumCulled = false;
      this.object.add(mesh);
    }
    this.root.add(this.wing);

    for (let i = 0; i < count; i++) {
      const butterfly: Butterfly = {
        perch: -1,
        color: 0,
        turn: 0,
        phase: random() * 10,
        gone: -1,
        here: 10,
        target: { position: new THREE.Vector3(), radius: 0.35, tap: () => this.find(i) },
      };
      this.all.push(butterfly);
      this.hide(i, null);
      butterfly.here = 10; // these have been sitting here all along
    }
    this.targets = this.all.map((b) => b.target);
  }

  /** The nearest one still hiding, for a hint. */
  nearest(x: number, z: number): THREE.Vector3 | null {
    let best: THREE.Vector3 | null = null;
    let distance = Infinity;
    for (const { gone, target } of this.all) {
      const d = Math.hypot(target.position.x - x, target.position.z - z);
      if (gone >= 0 || d >= distance) continue;
      distance = d;
      best = target.position;
    }
    return best;
  }

  update(dt: number): void {
    this.time += dt;
    for (let i = 0; i < this.all.length; i++) {
      const b = this.all[i]!;
      if (b.gone >= 0) {
        b.gone += dt;
        if (b.gone > BACK_AFTER) this.hide(i, b.target.position.clone());
      } else b.here += dt;
      this.pose(i, b);
    }
    for (const mesh of [...this.wings, this.bodies]) mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const mesh of [...this.wings, this.bodies]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
  }

  private find(i: number): void {
    const b = this.all[i]!;
    if (b.gone >= 0) return;
    b.gone = 0;
    b.target.radius = -1000; // out of reach until it hides again
    this.onFound(b.target.position.clone(), b.color);
  }

  private hide(i: number, from: THREE.Vector3 | null): void {
    const b = this.all[i]!;
    const taken = this.all.filter((other) => other !== b && other.perch >= 0);
    const free = this.perches
      .map((_, index) => index)
      .filter((index) => index !== b.perch && !taken.some((other) => other.perch === index));
    const apart = free.filter((index) => {
      const p = this.perches[index]!;
      return [from, ...taken.map((other) => other.target.position)].every(
        (q) => !q || Math.hypot(q.x - p.x, q.z - p.z) > APART,
      );
    });
    const choice = apart.length > 0 ? apart : free;
    b.perch = choice[Math.floor(this.random() * choice.length)] ?? b.perch;
    const { x, y, z } = this.perches[b.perch]!;
    b.target.position.set(x, y + 0.2, z);
    b.target.radius = 0.35;
    b.color = Math.floor(this.random() * BUTTERFLY_COLORS.length);
    // Roughly facing the camera, so that the open wings are seen from above.
    b.turn = Math.PI / 4 + (this.random() - 0.5) * 1.6;
    b.gone = -1;
    b.here = 0;
    const color = new THREE.Color(BUTTERFLY_COLORS[b.color]);
    for (const mesh of this.wings) {
      mesh.setColorAt(i, color);
      mesh.instanceColor!.needsUpdate = true;
    }
  }

  private pose(i: number, b: Butterfly): void {
    const { root, wing } = this;
    const { position } = b.target;
    const t = this.time + b.phase;
    let flap: number;
    let scale = SIZE * Math.min(1, b.here / 0.6);
    root.position.copy(position);
    root.rotation.set(-0.35, b.turn, 0, 'YXZ');
    if (b.gone >= 0) {
      const g = b.gone;
      flap = 0.2 + 1.1 * Math.abs(Math.sin(g * 22));
      root.position.x += Math.sin(g * 5) * g * 0.8;
      root.position.y += g * 3 + g * g * 1.5;
      root.position.z += (Math.cos(g * 5) - 1) * g * 0.5;
      root.rotation.y += g * 5;
      scale = SIZE * 1.4 * Math.max(0, 1 - Math.max(0, g - FLY_AWAY + 0.5) / 0.5);
    } else {
      // Mostly slow breathing wings, with a quick flutter now and then that gives it away.
      const flutter = t % 5.5 < 0.7;
      flap = flutter
        ? 0.2 + 1 * Math.abs(Math.sin(t * 20))
        : 0.35 + 0.3 * (1 + Math.sin(t * 2.2)) * 0.5;
      if (flutter) root.position.y += 0.18 * Math.sin(((t % 5.5) / 0.7) * Math.PI);
    }
    root.scale.setScalar(Math.max(1e-4, scale));
    root.updateMatrix();
    this.bodies.setMatrixAt(i, root.matrix);
    this.wings.forEach((mesh, side) => {
      wing.rotation.z = side === 0 ? flap : -flap;
      wing.updateMatrix();
      mesh.setMatrixAt(i, wing.matrix.premultiply(root.matrix));
    });
  }
}

/** An upper and a lower wing with a dark rim and a light spot; the instance color fills the rest. */
function wingGeometry(side: 1 | -1): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const blob = (
    [cx, cz]: [number, number],
    [rx, rz]: [number, number],
    turn: number,
    y: number,
    shade: [number, number, number],
  ) => {
    const n = 14;
    const at = (k: number) => {
      const a = (k / n) * Math.PI * 2;
      const x = Math.cos(a) * rx;
      const z = Math.sin(a) * rz;
      return [
        side * (cx + x * Math.cos(turn) - z * Math.sin(turn)),
        y,
        cz + x * Math.sin(turn) + z * Math.cos(turn),
      ];
    };
    for (let k = 0; k < n; k++) {
      positions.push(side * cx, y, cz, ...at(k), ...at(k + 1));
      colors.push(...shade, ...shade, ...shade);
    }
  };
  const rim: [number, number, number] = [0.12, 0.08, 0.16];
  const plain: [number, number, number] = [1, 1, 1];
  const light: [number, number, number] = [2.2, 2.2, 2.2];
  blob([0.3, 0.13], [0.33, 0.23], 0.5, 0, rim);
  blob([0.24, -0.17], [0.25, 0.19], -0.5, 0, rim);
  blob([0.29, 0.125], [0.27, 0.175], 0.5, 0.012, plain);
  blob([0.23, -0.165], [0.19, 0.135], -0.5, 0.012, plain);
  blob([0.38, 0.18], [0.07, 0.07], 0, 0.024, light);
  blob([0.28, -0.2], [0.05, 0.05], 0, 0.024, light);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}
