import { CanvasTexture, Group, Mesh, MeshStandardMaterial, SRGBColorSpace } from 'three';
import type { VehicleDef } from '../../shared/vehicles/index.ts';
import { paintAtlas, type Silhouette } from './atlas.ts';
import { axleGeometry, bodyGeometry, shellWidth, vehicleFrame } from './geometry.ts';
import { arcLengths, bodyOutline, outlineNormals } from '../../shared/outline.ts';
import type { Vehicle } from './types.ts';

const HOP_SECONDS = 0.75;

/** Builds a drivable toy from a vehicle definition and its flattened drawing. See ./types.ts. */
export function createVehicle(def: VehicleDef, drawing: TexImageSource | null): Vehicle {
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
  const material = new MeshStandardMaterial({ map: texture, roughness: 0.55, metalness: 0 });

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
  const meshes = [body, ...axles.map((a) => a.mesh)];
  for (const mesh of meshes) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  }
  rig.add(...meshes);

  let hopTime = -1;
  let phase = Math.random() * Math.PI * 2;
  let liveliness = 0;

  return {
    object,
    length: def.worldLength,
    update(dt, distance) {
      for (const { mesh, radius } of axles)
        mesh.rotation.z = (mesh.rotation.z - distance / radius) % (Math.PI * 2);

      if (dt > 0) {
        const speed = Math.min(1, Math.abs(distance) / dt / def.worldLength);
        liveliness += (speed - liveliness) * Math.min(1, dt * 5);
      }
      phase = (phase + dt * 11) % (Math.PI * 4);
      body.position.y = (Math.sin(phase) * 0.5 + 0.5) * 0.012 * def.worldLength * liveliness;
      body.rotation.z = Math.sin(phase / 2) * 0.012 * liveliness;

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
    dispose() {
      object.removeFromParent();
      for (const mesh of meshes) mesh.geometry.dispose();
      material.dispose();
      texture.dispose();
    },
  };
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
