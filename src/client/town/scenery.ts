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
import { addHarbor } from './scenery/harbor.ts';
import {
  addMetroStations,
  addTrainStations,
  addTramStops,
  addViaduct,
  addYardFurniture,
} from './scenery/lines.ts';
import {
  addBridges,
  addHill,
  addPier,
  addPlatform,
  addSails,
  addWindmill,
  SAILS,
} from './scenery/landmarks.ts';
import { addPort } from './scenery/port.ts';
import { addGround, addStreets } from './scenery/roads.ts';
import { addCircuit, addRaceArea } from './scenery/race.ts';
import { addSite, addSiteGround } from './scenery/site.ts';
import { addSpooky, addSpookyGround } from './scenery/spooky.ts';
import { addZooBridges, addZooWoods } from './scenery/zooWest.ts';
import { isInSpooky, isSpookyPaved } from './spooky.ts';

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

/** The city in 5 x 3 parts, so that what is out of view is not drawn. */
function partOf(x: number, z: number): string {
  const { minX, maxX, minZ, maxZ } = LAYOUT.bounds;
  const cell = (at: number, n: number) => Math.min(n - 1, Math.max(0, Math.floor(at * n)));
  return `${cell((x - minX) / (maxX - minX), 5)} ${cell((z - minZ) / (maxZ - minZ), 3)}`;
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
  const ground = new Builder(() => 'ground');
  addGround(ground, createRandom(3));
  const streets = new Builder((x, z) => (x > 15 || z < -20 ? 'streets new' : 'streets old'));
  addStreets(streets, network);
  const grim = new Builder(() => 'streets spooky');
  addSpookyGround(grim, createRandom(5));
  const circuit = new Builder(() => 'streets race');
  addCircuit(circuit);
  const sand = new Builder(() => 'ground site');
  addSiteGround(sand, createRandom(14));
  for (const flat of [ground, streets, grim, circuit, sand])
    for (const [name, geometry] of flat.build()) add(geometry, name).matrixAutoUpdate = false;

  const city = new Builder((x, z) => (isInSpooky(x, z) ? 'spooky' : partOf(x, z)));
  const random = createRandom(20);
  addHill(city, random);
  addWindmill(city);
  addBridges(city);
  addPlatform(city);
  addPier(city);
  addHarbor(city);
  addViaduct(city);
  addMetroStations(city);
  addTrainStations(city);
  addTramStops(city);
  addYardFurniture(city);
  addPort(city);
  for (const building of BUILDINGS) addBuilding(city, building);
  addGreenery(city, random);
  addSpooky(city, createRandom(31));
  addZooWoods(city, createRandom(8));
  // They stand on the sites of the zoo, where nothing else of the scenery may be.
  const bridges = new Builder(() => 'zoo bridges');
  addZooBridges(bridges);
  const racing = new Builder(() => 'race');
  addRaceArea(racing, createRandom(12));
  const works = new Builder(() => 'site');
  addSite(works, createRandom(15));
  for (const [name, geometry] of [city, bridges, racing, works].flatMap((b) => [...b.build()])) {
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
  return surfaceAt(x, z) !== 'grass' || isSpookyPaved(x, z) || isRiver(x, z);
}
