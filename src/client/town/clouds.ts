import * as THREE from 'three';
import { createRandom } from './random.ts';
import { project, unproject, type Bounds } from './view.ts';

const COUNT = 7;
const HEIGHT = 9;

/** Puffy clouds drifting along the far edge of the city, where they never hide a street. */
export class Clouds {
  readonly object: THREE.InstancedMesh;
  private readonly blobs: { cloud: number; x: number; y: number; z: number; r: number }[] = [];
  private readonly clouds: { at: number; lane: number; speed: number; size: number }[] = [];
  private readonly dummy = new THREE.Object3D();

  private readonly left: number;
  private readonly span: number;
  private readonly back: number;

  constructor(bounds: Bounds) {
    this.left = project(bounds.minX, 0, bounds.maxZ).x - 6;
    this.span = project(bounds.maxX, 0, bounds.minZ).x + 6 - this.left;
    this.back = project(bounds.minX, 0, bounds.minZ).y;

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

  update(dt: number, camera: THREE.Camera): void {
    for (const cloud of this.clouds) cloud.at = (cloud.at + (cloud.speed * dt) / this.span) % 1;
    this.blobs.forEach((blob, i) => {
      const cloud = this.clouds[blob.cloud]!;
      const { size } = cloud;
      const spot = unproject({
        x: this.left + cloud.at * this.span,
        y: this.back - cloud.lane * 3,
      });
      this.dummy.position
        .set(blob.x * size, blob.y * size, blob.z * size)
        .applyQuaternion(camera.quaternion);
      this.dummy.position.x += spot.x;
      this.dummy.position.y += HEIGHT;
      this.dummy.position.z += spot.z;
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
