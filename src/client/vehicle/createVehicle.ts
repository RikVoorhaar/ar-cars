import {
  Box3,
  CanvasTexture,
  DataTexture,
  Group,
  LinearFilter,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  type BufferGeometry,
} from 'three';
import type { VehicleDef } from '../../shared/vehicles/index.ts';
import { faceOf, paintAtlas, type Silhouette } from './atlas.ts';
import {
  axleGeometry,
  bodyGeometry,
  eyeGeometry,
  eyePoint,
  lampGeometry,
  rodGeometry,
  shellWidth,
  vehicleFrame,
} from './geometry.ts';
import { arcLengths, bodyOutline, outlineNormals } from '../../shared/outline.ts';
import { createLights, nightfall } from './nightLights.ts';
import type { Vehicle } from './types.ts';

const HOP_SECONDS = 0.75;
/** How long it takes for all lamps to have had their turn. */
const LAMP_SECONDS = 1.1;
const BLINK_SECONDS = 0.16;

/** Builds a drivable toy from a vehicle definition and its flattened drawing. See ./types.ts. */
export function createVehicle(
  def: VehicleDef,
  drawing: TexImageSource | null,
  /** `lights` 'rear' is for the last car of a train, which drives backwards; false is never any. */
  { lights = 'front' }: { lights?: 'front' | 'rear' | false } = {},
): Vehicle {
  const outline = bodyOutline(def, 2);
  const silhouette: Silhouette = {
    outline,
    normals: outlineNormals(outline),
    arcs: arcLengths(outline),
  };
  const frame = vehicleFrame(def, outline);

  const texture = new CanvasTexture(paintAtlas(def, silhouette, drawing, shellWidth(def)));
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  const material = new MeshStandardMaterial({
    map: texture,
    roughness: 0.55,
    metalness: 0,
    // At night a drawing shines a little by itself, so that it can still be seen well.
    emissive: '#ffffff',
    emissiveMap: texture,
    emissiveIntensity: 0,
  });

  const object = new Group();
  object.name = def.id;
  // Everything hops together; only the body wobbles.
  const rig = new Group();
  object.add(rig);
  const body = new Mesh(bodyGeometry(def, silhouette, frame), material);
  const axles = def.wheels.map((wheel) => {
    const mesh = new Mesh(axleGeometry(def, wheel, frame.scale), material);
    mesh.position.set(
      (wheel.x - frame.originX) * frame.scale,
      (frame.groundY - wheel.y) * frame.scale,
      0,
    );
    return { mesh, radius: wheel.radius * frame.scale };
  });
  const lampShape = lampGeometry(def, frame);
  const lamps = lampShape && createLamps(lampShape, texture);
  if (lamps) body.add(lamps.mesh);
  const face = faceOf(def, silhouette);
  const eyes = face && new Mesh(eyeGeometry(face, frame.scale), material);
  if (face && eyes) {
    const { x, y } = eyePoint(face, outline);
    eyes.position.set((x - frame.originX) * frame.scale, (frame.groundY - y) * frame.scale, 0);
    body.add(eyes);
  }
  const rodShape = rodGeometry(def, frame);
  const rod = rodShape && new Mesh(rodShape, material);
  const crank = (def.props?.find((prop) => prop.crank)?.crank ?? 0) * frame.scale;
  const placeRod = () => {
    const turn = axles[0]?.mesh.rotation.z ?? 0;
    rod?.position.set(Math.cos(turn) * crank, Math.sin(turn) * crank, 0);
  };
  placeRod();
  const meshes = [
    body,
    ...axles.map((a) => a.mesh),
    ...(eyes ? [eyes] : []),
    ...(rod ? [rod] : []),
  ];
  for (const mesh of meshes) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
  rig.add(body, ...axles.map((a) => a.mesh), ...(rod ? [rod] : []));

  const bodyBox = new Box3().setFromObject(object);
  const lit =
    lights &&
    createLights(def, bodyBox.max.x, bodyBox.min.x, def.width * frame.scale, lights === 'rear');
  if (lit) object.add(lit);

  let hopTime = -1;
  let phase = Math.random() * Math.PI * 2;
  let liveliness = 0;
  let nextBlink = 1 + Math.random() * 4;

  return {
    object,
    length: def.worldLength,
    update(dt, distance) {
      for (const { mesh, radius } of axles)
        mesh.rotation.z = (mesh.rotation.z - distance / radius) % (Math.PI * 2);
      placeRod();
      material.emissiveIntensity = lit ? nightfall.value * 0.42 : 0;
      if (lit) lit.visible = nightfall.value > 0.2;

      if (dt > 0) {
        const speed = Math.min(1, Math.abs(distance) / dt / def.worldLength);
        liveliness += (speed - liveliness) * Math.min(1, dt * 5);
      }
      phase = (phase + dt * 11) % (Math.PI * 4);
      body.position.y = (Math.sin(phase) * 0.5 + 0.5) * 0.012 * def.worldLength * liveliness;
      body.rotation.z = Math.sin(phase / 2) * 0.012 * liveliness;

      if (lamps) lamps.glow.offset.x = (lamps.glow.offset.x - dt / LAMP_SECONDS) % 1;
      if (eyes) {
        nextBlink -= dt;
        const closed = nextBlink < 0 ? Math.sin((-nextBlink / BLINK_SECONDS) * Math.PI) : 0;
        eyes.scale.y = Math.max(0.06, 1 - Math.max(0, closed));
        if (nextBlink < -BLINK_SECONDS) nextBlink = 2 + Math.random() * 5;
      }

      if (hopTime < 0) return;
      hopTime += dt;
      const pose = hopPose(hopTime / HOP_SECONDS);
      rig.position.y = pose.height * 0.3 * def.worldLength;
      rig.scale.set(1 / Math.sqrt(pose.stretch), pose.stretch, 1 / Math.sqrt(pose.stretch));
      if (hopTime >= HOP_SECONDS) hopTime = -1;
    },
    hop() {
      hopTime = 0;
    },
    repaint(next) {
      texture.image = paintAtlas(def, silhouette, next, shellWidth(def));
      texture.needsUpdate = true;
    },
    dispose() {
      object.removeFromParent();
      for (const mesh of meshes) mesh.geometry.dispose();
      if (lit) lit.geometry.dispose();
      material.dispose();
      texture.dispose();
      if (!lamps) return;
      lamps.mesh.geometry.dispose();
      lamps.mesh.material.dispose();
      lamps.glow.dispose();
    },
  };
}

/** One mesh for all lamps. A soft pulse of light slides over them, so that they take turns. */
function createLamps(geometry: BufferGeometry, map: CanvasTexture) {
  const size = 32;
  const pulse = new Uint8Array(size * 4);
  for (let i = 0; i < size; i++) {
    const level = Math.max(0, Math.cos(((i + 0.5) / size) * Math.PI * 2)) ** 1.5;
    pulse.fill(Math.round(level * 255), i * 4, i * 4 + 4);
  }
  const glow = new DataTexture(pulse, size, 1);
  glow.magFilter = glow.minFilter = LinearFilter;
  glow.wrapS = RepeatWrapping;
  glow.channel = 1;
  glow.offset.x = Math.random();
  glow.needsUpdate = true;
  const material = new MeshStandardMaterial({
    map,
    roughness: 0.3,
    emissive: '#ffffff',
    emissiveIntensity: 0.6,
    emissiveMap: glow,
  });
  return { mesh: new Mesh(geometry, material), glow };
}

/** Crouch, jump, land with a squash and settle. `t` runs from 0 to 1; height peaks at 1. */
export function hopPose(t: number): { height: number; stretch: number } {
  const TAKEOFF = 0.15;
  const LANDING = 0.65;
  if (t <= 0 || t >= 1) return { height: 0, stretch: 1 };
  if (t < TAKEOFF) return { height: 0, stretch: 1 - 0.22 * Math.sin((t / TAKEOFF) * Math.PI) };
  if (t < LANDING) {
    const u = (t - TAKEOFF) / (LANDING - TAKEOFF);
    return {
      height: 4 * u * (1 - u),
      stretch: 1 + 0.16 * Math.abs(Math.cos(u * Math.PI)) * Math.sin(u * Math.PI) * 2,
    };
  }
  const u = (t - LANDING) / (1 - LANDING);
  return { height: 0, stretch: 1 - 0.26 * Math.sin(u * Math.PI * 2) * (1 - u) };
}
