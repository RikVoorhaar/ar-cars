import * as THREE from 'three';
import { SEASONS, type Season } from '../../shared/climate.ts';
import { BUILDINGS, LAYOUT } from './layout.ts';
import { glowGeometry, glowMaterial, type Glow } from './glow.ts';
import { Mood } from './mood.ts';
import type { Network } from './network.ts';
import { isRiver } from './plan.ts';
import { createRandom } from './random.ts';
import { Builder } from './scenery/builder.ts';
import { addBuilding } from './scenery/buildings.ts';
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
import { addFarm, addFarmGround } from './scenery/farmland.ts';
import { addSite, addSiteGround } from './scenery/site.ts';
import { addSpooky, addSpookyGround } from './scenery/spooky.ts';
import { addZooBridges, addZooWoods } from './scenery/zooWest.ts';
import type { WildSpots } from './life/meadow.ts';
import { isSpookyPaved } from './spooky.ts';
import { addTint, KIND } from './tint.ts';

/**
 * Everything that stands still, merged into a few meshes, plus the windmill's sails. The road
 * surface is at y = 0, sidewalks and grass blocks are slightly raised.
 */
export interface Scenery {
  object: THREE.Object3D;
  /** Where there is still room in the grass in each season. */
  wild: WildSpots;
  update(dt: number): void;
  dispose(): void;
}

/** The city in 5 x 3 parts, so that what is out of view is not drawn. */
function partOf(x: number, z: number): string {
  const { minX, maxX, minZ, maxZ } = LAYOUT.bounds;
  const cell = (at: number, n: number) => Math.min(n - 1, Math.max(0, Math.floor(at * n)));
  return `${cell((x - minX) / (maxX - minX), 5)} ${cell((z - minZ) / (maxZ - minZ), 3)}`;
}

export function createScenery(network: Network, mood = new Mood()): Scenery {
  const shine = glowMaterial();
  const material = new THREE.MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  material.onBeforeCompile = (shader) => addTint(shader, mood.uniforms);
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
  // No seasons here, and no snow.
  grim.only = KIND.clear;
  addSpookyGround(grim, createRandom(5));
  const circuit = new Builder(() => 'streets race');
  circuit.only = KIND.clear;
  addCircuit(circuit);
  const sand = new Builder(() => 'ground site');
  addSiteGround(sand, createRandom(14));
  const soil = new Builder(() => 'ground farm');
  addFarmGround(soil, createRandom(16));
  for (const flat of [ground, streets, grim, circuit, sand, soil])
    for (const [name, geometry] of flat.build()) add(geometry, name).matrixAutoUpdate = false;

  const city = new Builder(partOf);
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
  const seasons = Object.fromEntries(
    SEASONS.map((season) => [season, new Builder(partOf)]),
  ) as Record<Season, Builder>;
  const wild = addGreenery(city, random, seasons);
  const haunted = new Builder(() => 'spooky');
  haunted.only = KIND.clear;
  addSpooky(haunted, createRandom(31));
  addZooWoods(city, createRandom(8));
  // They stand on the sites of the zoo, where nothing else of the scenery may be.
  const bridges = new Builder(() => 'zoo bridges');
  addZooBridges(bridges);
  const racing = new Builder(() => 'race');
  addRaceArea(racing, createRandom(12));
  const works = new Builder(() => 'site');
  addSite(works, createRandom(15));
  const farm = new Builder(() => 'farm');
  addFarm(farm, createRandom(17));
  for (const [name, geometry] of [city, haunted, bridges, racing, works, farm].flatMap((b) => [
    ...b.build(),
  ])) {
    const mesh = add(geometry, name);
    mesh.castShadow = true;
    mesh.matrixAutoUpdate = false;
  }

  // What belongs to one season grows out of the ground when that comes.
  const seasonal = SEASONS.map((season) => {
    const group = new THREE.Group();
    group.name = season;
    const chunks = seasons[season].build();
    for (const [name, geometry] of chunks) {
      const mesh = add(geometry, `${season} ${name}`);
      mesh.castShadow = true;
      group.add(mesh);
    }
    let lights: THREE.Mesh | null = null;
    if (seasons[season].glows.length) {
      const discs = glowGeometry(seasons[season].glows);
      geometries.push(discs);
      group.add((lights = new THREE.Mesh(discs, shine)));
      lights.renderOrder = 2;
    }
    object.add(group);
    return { season, group, lights };
  });

  const wings = new Builder(() => 'sails');
  addSails(wings);
  const sails = add(wings.build().get('sails')!, 'sails');
  sails.castShadow = true;
  sails.position.set(SAILS.x, SAILS.y, SAILS.z);
  sails.rotation.order = 'YXZ';
  sails.rotation.y = SAILS.turn;

  const glows: Glow[] = [city, bridges, racing, works, farm].flatMap((b) => b.glows);
  const discs = glowGeometry(glows);
  geometries.push(discs);
  const lights = new THREE.Mesh(discs, shine);
  lights.name = 'lights';
  lights.renderOrder = 2;
  lights.matrixAutoUpdate = false;
  object.add(lights);

  return {
    object,
    wild,
    update(dt) {
      // They go on when it is getting dark, not all by a little at once from the start.
      shine.opacity = Math.min(1, Math.max(0, mood.dark * 1.5 - 0.4));
      lights.visible = shine.opacity > 0;
      for (const { season, group, lights } of seasonal) {
        const share = mood.share[season];
        group.visible = share > 0;
        group.scale.y = Math.max(0.001, share * share * (3 - 2 * share));
        if (lights) lights.visible = shine.opacity > 0;
      }
      sails.rotation.z -= dt * (0.7 + mood.weather.wind * 1.3);
    },
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      material.dispose();
      shine.dispose();
    },
  };
}

/** Whether a spot on the ground is asphalt, sidewalk or water, where no flowers grow. */
export function isPaved(x: number, z: number): boolean {
  return surfaceAt(x, z) !== 'grass' || isSpookyPaved(x, z) || isRiver(x, z);
}
