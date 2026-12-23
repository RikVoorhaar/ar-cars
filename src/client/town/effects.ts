import * as THREE from 'three';

const CONFETTI = [0xff4d6d, 0xffd23f, 0x3ddc84, 0x3d8bfd, 0xb15cff, 0xff9248].map(
  (c) => new THREE.Color(c),
);
const DUST = [0xffffff, 0xfff3c4, 0xffe08a].map((c) => new THREE.Color(c));
const PETALS = [0xff6f91, 0xffd23f, 0xffffff, 0xb388ff, 0xff9248].map((c) => new THREE.Color(c));
const HEART = new THREE.Color(0xffe066);

interface Bit {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  spin: number;
  angle: number;
  age: number;
  life: number;
  size: number;
  gravity: number;
}
interface Flower {
  x: number;
  y: number;
  z: number;
  age: number;
  turn: number;
}

/** Enough for 30 cars, all trains and all boats to leave a trail. */
const BITS = 1500;
const FLOWERS = 24;
const FLOWER_LIFE = 9;

/** Confetti, puffs and tapped-up flowers, each a fixed pool in a single draw call. */
export class Effects {
  readonly object = new THREE.Group();
  private readonly bits: Bit[] = [];
  private nextBit = 0;
  private readonly bitMesh: THREE.InstancedMesh;
  private readonly flowers: (Flower | undefined)[] = new Array(FLOWERS).fill(undefined);
  private nextFlower = 0;
  private readonly petalMesh: THREE.InstancedMesh;
  private readonly heartMesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();

  constructor() {
    const pool = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number) => {
      const mesh = new THREE.InstancedMesh(geometry, material, count);
      mesh.frustumCulled = false;
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      for (let i = 0; i < count; i++) {
        mesh.setMatrixAt(i, this.dummy.matrix);
        mesh.setColorAt(i, HEART);
      }
      mesh.visible = false;
      this.object.add(mesh);
      return mesh;
    };
    this.bitMesh = pool(
      new THREE.PlaneGeometry(1, 0.7),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
      BITS,
    );

    // Five round petals lying flat; the heart sits on top.
    const petals = new THREE.Shape();
    for (let i = 0; i <= 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const r = 0.3 + 0.14 * Math.cos(a * 5);
      if (i === 0) petals.moveTo(r, 0);
      else petals.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    const flat = new THREE.ShapeGeometry(petals).rotateX(-Math.PI / 2).translate(0, 0.3, 0);
    this.petalMesh = pool(flat, new THREE.MeshBasicMaterial(), FLOWERS);
    this.heartMesh = pool(
      new THREE.SphereGeometry(0.13, 8, 6).translate(0, 0.33, 0),
      new THREE.MeshBasicMaterial(),
      FLOWERS,
    );
  }

  private burst(
    at: THREE.Vector3,
    count: number,
    colors: THREE.Color[],
    options: {
      out: number;
      up: number;
      life: number;
      size: number;
      gravity: number;
    },
  ): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const out = options.out * (0.3 + 0.7 * Math.random());
      const index = this.nextBit;
      this.nextBit = (index + 1) % BITS;
      this.bits[index] = {
        position: at.clone(),
        velocity: new THREE.Vector3(
          Math.cos(a) * out,
          options.up * (0.5 + 0.5 * Math.random()),
          Math.sin(a) * out,
        ),
        spin: (Math.random() - 0.5) * 16,
        angle: a,
        age: 0,
        life: options.life * (0.7 + 0.3 * Math.random()),
        size: options.size,
        gravity: options.gravity,
      };
      this.bitMesh.setColorAt(index, colors[Math.floor(Math.random() * colors.length)]!);
    }
    this.bitMesh.instanceColor!.needsUpdate = true;
  }

  confetti(at: THREE.Vector3): void {
    this.burst(at, 90, CONFETTI, { out: 4.2, up: 7.5, life: 2.4, size: 0.3, gravity: 7 });
  }

  /** Little stars of a tapped car. */
  sparkle(at: THREE.Vector3): void {
    this.burst(at, 12, CONFETTI, { out: 2.4, up: 3.6, life: 0.8, size: 0.2, gravity: 6 });
  }

  /** A few bits behind a car that is celebrating. */
  trail(at: THREE.Vector3): void {
    this.burst(at, 3, CONFETTI, { out: 1.3, up: 4, life: 1, size: 0.3, gravity: 5 });
  }

  puff(at: THREE.Vector3): void {
    this.burst(at, 12, DUST, { out: 2, up: 1.6, life: 0.6, size: 0.3, gravity: 1 });
  }

  flower(at: THREE.Vector3): void {
    const index = this.nextFlower;
    this.nextFlower = (index + 1) % FLOWERS;
    this.flowers[index] = { x: at.x, y: at.y, z: at.z, age: 0, turn: Math.random() * 6 };
    this.petalMesh.setColorAt(index, PETALS[Math.floor(Math.random() * PETALS.length)]!);
    this.petalMesh.instanceColor!.needsUpdate = true;
    this.burst(at, 5, DUST, { out: 1.4, up: 2, life: 0.5, size: 0.14, gravity: 4 });
  }

  update(dt: number): void {
    const d = this.dummy;
    let any = false;
    this.bits.forEach((bit, i) => {
      if (bit.age >= bit.life) return;
      any = true;
      bit.age += dt;
      bit.velocity.y -= bit.gravity * dt;
      bit.velocity.multiplyScalar(Math.exp(-1.2 * dt));
      bit.position.addScaledVector(bit.velocity, dt);
      if (bit.position.y < 0.12) bit.position.y = 0.12;
      bit.angle += bit.spin * dt;
      const fade = Math.min(1, ((bit.life - bit.age) / bit.life) * 3);
      d.position.copy(bit.position);
      d.rotation.set(bit.angle, bit.angle * 0.7, bit.angle * 0.4);
      d.scale.setScalar(bit.age >= bit.life ? 0 : bit.size * fade);
      d.updateMatrix();
      this.bitMesh.setMatrixAt(i, d.matrix);
    });
    this.bitMesh.visible = any;
    if (any) this.bitMesh.instanceMatrix.needsUpdate = true;

    any = false;
    this.flowers.forEach((flower, i) => {
      if (!flower) return;
      any = true;
      flower.age += dt;
      const t = Math.min(1, flower.age / 0.45);
      const pop = 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2; // overshoots a little
      const scale =
        flower.age >= FLOWER_LIFE
          ? 0
          : Math.max(0, pop) * Math.min(1, (FLOWER_LIFE - flower.age) / 0.5);
      d.position.set(flower.x, flower.y, flower.z);
      d.rotation.set(0.12 * Math.sin(flower.age * 2.5), flower.turn, 0);
      d.scale.setScalar(scale);
      d.updateMatrix();
      this.petalMesh.setMatrixAt(i, d.matrix);
      this.heartMesh.setMatrixAt(i, d.matrix);
      if (flower.age >= FLOWER_LIFE) this.flowers[i] = undefined;
    });
    this.petalMesh.visible = this.heartMesh.visible = any;
    if (any)
      this.petalMesh.instanceMatrix.needsUpdate = this.heartMesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const mesh of [this.bitMesh, this.petalMesh, this.heartMesh]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
  }
}
