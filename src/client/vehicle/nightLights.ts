import * as THREE from 'three';
import type { VehicleDef } from '../../shared/vehicles/index.ts';
import { glowMaterial } from '../town/glow.ts';

/** How dark it is, from 0 to 1. The town sets this, and the lights of all vehicles follow. */
export const nightfall = { value: 0 };

const HEAD = new THREE.Color(0xffe2a0);
const TAIL = new THREE.Color(0xff3a2e);
/** Height of the light on the street. */
const LOW = 0.055;

/** Two beams on the street in front, two bright spots, and red lights at the back. */
function lightGeometry(def: VehicleDef, front: number, back: number, width: number, rear: boolean) {
  const positions: number[] = [];
  const colors: number[] = [];
  const corner = (x: number, y: number, z: number, color: THREE.Color, light: number) => {
    positions.push(x, y, z);
    colors.push(color.r * light, color.g * light, color.b * light);
  };
  const beam = (
    from: number,
    direction: 1 | -1,
    color: THREE.Color,
    reach: number,
    bright: number,
  ) => {
    // Strips from the lamp outwards, which fade towards the end and to the sides.
    const steps = 5;
    const at = (i: number) => {
      const t = i / steps;
      return {
        x: from + direction * reach * t,
        half: width * (0.34 + 0.62 * t),
        light: bright * (1 - t) ** 1.4 * Math.min(1, 0.35 + t * 4),
      };
    };
    for (let i = 0; i < steps; i++) {
      const [a, b] = [at(i), at(i + 1)];
      for (const side of [-1, 1]) {
        corner(a.x, LOW, 0, color, a.light);
        corner(b.x, LOW, 0, color, b.light);
        corner(a.x, LOW, side * a.half, color, 0);
        corner(a.x, LOW, side * a.half, color, 0);
        corner(b.x, LOW, 0, color, b.light);
        corner(b.x, LOW, side * b.half, color, 0);
      }
    }
  };
  /** A round glow that stands upright across the vehicle. */
  const spot = (x: number, y: number, z: number, r: number, color: THREE.Color, light: number) => {
    const n = 8;
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
      corner(x, y, z, color, light);
      corner(x, y + Math.sin(a) * r, z + Math.cos(a) * r, color, 0);
      corner(x, y + Math.sin(b) * r, z + Math.cos(b) * r, color, 0);
    }
  };
  // Wagons are pulled: they have no lights of their own but the red ones.
  const leads = def.rail?.role !== 'wagon' && !rear;
  if (leads) {
    beam(front - 0.05, 1, HEAD, def.boat ? 2.4 : 2.9, 0.8);
    for (const side of [-1, 1]) spot(front + 0.04, 0.42, side * width * 0.27, 0.24, HEAD, 0.7);
  } else if (rear) beam(front - 0.05, 1, TAIL, 0.9, 0.35);
  beam(back + 0.05, -1, TAIL, 0.8, 0.4);
  for (const side of [-1, 1]) spot(back - 0.03, 0.4, side * width * 0.3, 0.17, TAIL, 0.8);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

/** One for all vehicles, so that it changes for all of them at once. */
let shared: THREE.MeshBasicMaterial | null = null;

/** The lights of a vehicle that reaches from `back` to `front`. Hidden by day. */
export function createLights(
  def: VehicleDef,
  front: number,
  back: number,
  width: number,
  rear: boolean,
): THREE.Mesh {
  shared ??= glowMaterial();
  const mesh = new THREE.Mesh(lightGeometry(def, front, back, width, rear), shared);
  mesh.name = 'lights';
  mesh.renderOrder = 2;
  mesh.visible = false;
  mesh.onBeforeRender = () => {
    shared!.opacity = Math.min(1, Math.max(0, nightfall.value * 1.5 - 0.3));
  };
  return mesh;
}
