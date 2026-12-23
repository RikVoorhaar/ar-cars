import * as THREE from 'three';
import { createRandom } from './random.ts';

const COUNT = 5;

/** Puffy clouds drifting across the top of the screen, wherever that is for the current camera. */
export class Clouds {
  readonly object: THREE.InstancedMesh;
  private readonly blobs: { cloud: number; x: number; y: number; z: number; r: number }[] = [];
  private readonly clouds: { at: number; lane: number; speed: number; size: number }[] = [];
  private readonly dummy = new THREE.Object3D();

  constructor() {
    const random = createRandom(4);
    for (let c = 0; c < COUNT; c++) {
      this.clouds.push({
        at: (c + random() * 0.5) / COUNT,
        lane: (c * 0.37) % 1,
        speed: 0.35 + random() * 0.3,
        size: 0.8 + random() * 0.5,
      });
      for (const [x, y, z, r] of [
        [0, 0.3, 0, 0.8],
        [-1.25, -0.08, 0.1, 0.42],
        [1.3, -0.05, 0, 0.46],
        [0.7, 0.08, 0.3, 0.6],
        [-0.65, 0.02, 0.3, 0.55],
      ] as const) {
        this.blobs.push({ cloud: c, x, y, z, r: r * (0.9 + random() * 0.2) });
      }
    }
    this.object = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 2),
      new THREE.MeshLambertMaterial({
        color: 0xffffff,
        emissive: 0x9fb4c8,
        emissiveIntensity: 0.35,
      }),
      this.blobs.length,
    );
    this.object.frustumCulled = false;
  }

  /**
   * `width` is the visible width and `top` the distance from the world origin to the top of the
   * screen, in world units; `band` is how much room there is above the town.
   */
  update(
    dt: number,
    camera: THREE.Camera,
    middle: number,
    width: number,
    top: number,
    band: number,
  ): void {
    this.object.visible = band > 1.6;
    if (!this.object.visible) return;
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    const towards = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 2);
    const span = width + 7;
    for (const cloud of this.clouds) cloud.at = (cloud.at + (cloud.speed * dt) / span) % 1;
    const room = Math.min(band, 9);
    this.blobs.forEach((blob, i) => {
      const cloud = this.clouds[blob.cloud]!;
      const size = cloud.size * Math.min(1, room / 4);
      this.dummy.position
        .set(0, 0, 0)
        .addScaledVector(right, middle + (cloud.at - 0.5) * span + blob.x * size)
        .addScaledVector(up, top - 0.6 - cloud.lane * room * 0.8 + blob.y * size)
        .addScaledVector(towards, 30 + blob.z * size);
      this.dummy.quaternion.copy(camera.quaternion);
      this.dummy.scale.setScalar(blob.r * size);
      this.dummy.updateMatrix();
      this.object.setMatrixAt(i, this.dummy.matrix);
    });
    this.object.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.object.geometry.dispose();
    (this.object.material as THREE.Material).dispose();
    this.object.dispose();
  }
}
