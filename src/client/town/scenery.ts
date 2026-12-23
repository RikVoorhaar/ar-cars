import * as THREE from 'three';
import { BUILDINGS, LAYOUT } from './layout.ts';
import type { Network } from './network.ts';
import { isRiver } from './plan.ts';
import { createRandom } from './random.ts';
import { Builder } from './scenery/builder.ts';
import { addBuilding } from './scenery/buildings.ts';
import { GRASS } from './scenery/colors.ts';
import { addGreenery } from './scenery/greenery.ts';
import { surfaceAt } from './scenery/ground.ts';
import {
  addBridges,
  addHill,
  addPier,
  addPlatform,
  addSails,
  addWindmill,
  SAILS,
} from './scenery/landmarks.ts';
import { addGround, addStreets } from './scenery/roads.ts';

/**
 * Everything that stands still, merged into a few meshes, plus the windmill's sails. The road
 * surface is at y = 0, sidewalks and grass blocks are slightly raised.
 */
export interface Scenery {
  object: THREE.Object3D;
  update(dt: number): void;
  dispose(): void;
}

export const GROUND_COLOR = GRASS;

/** The city in 4 x 2 parts, so that what is out of view is not drawn. */
function partOf(x: number, z: number): string {
  const { minX, maxX, minZ, maxZ } = LAYOUT.bounds;
  const column = Math.min(3, Math.max(0, Math.floor(((x - minX) / (maxX - minX)) * 4)));
  return `${column} ${z < (minZ + maxZ) / 2 ? 'back' : 'front'}`;
}

export function createScenery(network: Network): Scenery {
  const material = new THREE.MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const object = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const add = (geometry: THREE.BufferGeometry, name: string): THREE.Mesh => {
    geometries.push(geometry);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    object.add(mesh);
    return mesh;
  };

  // Flat things that cast no shadow.
  const flat = new Builder(() => 'ground');
  addGround(flat, createRandom(3));
  addStreets(flat, network);
  for (const [name, geometry] of flat.build()) add(geometry, name).matrixAutoUpdate = false;

  const city = new Builder(partOf);
  const random = createRandom(20);
  addHill(city, random);
  addWindmill(city);
  addBridges(city);
  addPlatform(city);
  addPier(city);
  for (const building of BUILDINGS) addBuilding(city, building);
  addGreenery(city, random);
  for (const [name, geometry] of city.build()) {
    const mesh = add(geometry, name);
    mesh.castShadow = true;
    mesh.matrixAutoUpdate = false;
  }

  const wings = new Builder(() => 'sails');
  addSails(wings);
  const sails = add(wings.build().get('sails')!, 'sails');
  sails.castShadow = true;
  sails.position.set(SAILS.x, SAILS.y, SAILS.z);
  sails.rotation.order = 'YXZ';
  sails.rotation.y = SAILS.turn;

  return {
    object,
    update(dt) {
      sails.rotation.z -= dt * 0.7;
    },
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      material.dispose();
    },
  };
}

/** Whether a spot on the ground is asphalt, sidewalk or water, where no flowers grow. */
export function isPaved(x: number, z: number): boolean {
  return surfaceAt(x, z) !== 'grass' || isRiver(x, z);
}
