import * as THREE from 'three';

type Triple = readonly [number, number, number];

const matrix = new THREE.Matrix4();
const euler = new THREE.Euler();
const quaternion = new THREE.Quaternion();
const place = new THREE.Vector3();
const size = new THREE.Vector3();
const NO_TURN: Triple = [0, 0, 0];
const NO_SCALE: Triple = [1, 1, 1];

/** One rigid shape made of colored primitives. Positions are those of the primitive's middle. */
export class Sculpt {
  readonly parts: THREE.BufferGeometry[] = [];

  add(
    geometry: THREE.BufferGeometry,
    color: number,
    x = 0,
    y = 0,
    z = 0,
    turn: Triple = NO_TURN,
    scale: Triple = NO_SCALE,
  ): this {
    matrix.compose(
      place.set(x, y, z),
      quaternion.setFromEuler(euler.set(...turn)),
      size.set(...scale),
    );
    geometry.applyMatrix4(matrix);
    geometry.deleteAttribute('uv');
    const count = geometry.getAttribute('position').count;
    if (!geometry.index) geometry.setIndex([...Array(count).keys()]);
    const c = new THREE.Color(color);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) c.toArray(colors, i * 3);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(geometry);
    return this;
  }

  /** Another shape as a whole, turned around its own origin and then moved. */
  attach(other: Sculpt, x: number, y: number, z: number, turn: Triple = NO_TURN): this {
    matrix.compose(
      place.set(x, y, z),
      quaternion.setFromEuler(euler.set(...turn)),
      size.set(1, 1, 1),
    );
    for (const geometry of other.parts) this.parts.push(geometry.applyMatrix4(matrix));
    return this;
  }

  box(
    w: number,
    h: number,
    d: number,
    color: number,
    x = 0,
    y = 0,
    z = 0,
    turn: Triple = NO_TURN,
  ): this {
    return this.add(new THREE.BoxGeometry(w, h, d), color, x, y, z, turn);
  }

  ball(r: number, color: number, x = 0, y = 0, z = 0, scale: Triple = NO_SCALE, sides = 8): this {
    return this.add(
      new THREE.SphereGeometry(r, sides, Math.max(3, Math.round(sides * 0.6))),
      color,
      x,
      y,
      z,
      NO_TURN,
      scale,
    );
  }

  /** The cheapest round thing, for eyes, berries and the like. */
  dot(r: number, color: number, x = 0, y = 0, z = 0, scale: Triple = NO_SCALE): this {
    return this.add(new THREE.OctahedronGeometry(r), color, x, y, z, NO_TURN, scale);
  }

  /** Upper part of a ball, open below. `share` 0.5 is half a ball. */
  dome(
    r: number,
    color: number,
    x = 0,
    y = 0,
    z = 0,
    share = 0.5,
    turn: Triple = NO_TURN,
    sides = 8,
  ): this {
    return this.add(
      new THREE.SphereGeometry(r, sides, 3, 0, Math.PI * 2, 0, Math.PI * share),
      color,
      x,
      y,
      z,
      turn,
    );
  }

  tube(
    top: number,
    bottom: number,
    h: number,
    color: number,
    x = 0,
    y = 0,
    z = 0,
    turn: Triple = NO_TURN,
    sides = 8,
    open = false,
  ): this {
    return this.add(
      new THREE.CylinderGeometry(top, bottom, h, sides, 1, open),
      color,
      x,
      y,
      z,
      turn,
    );
  }

  cone(
    r: number,
    h: number,
    color: number,
    x = 0,
    y = 0,
    z = 0,
    turn: Triple = NO_TURN,
    sides = 8,
  ): this {
    return this.add(new THREE.ConeGeometry(r, h, sides), color, x, y, z, turn);
  }

  ring(
    r: number,
    thickness: number,
    color: number,
    x = 0,
    y = 0,
    z = 0,
    turn: Triple = NO_TURN,
    sides = 20,
    arc = Math.PI * 2,
  ): this {
    return this.add(new THREE.TorusGeometry(r, thickness, 4, sides, arc), color, x, y, z, turn);
  }

  /** A thin round bar between two points. */
  bar(a: Triple, b: Triple, r: number, color: number, sides = 5): this {
    const from = new THREE.Vector3(...a);
    const along = new THREE.Vector3(...b).sub(from);
    const geometry = new THREE.CylinderGeometry(r, r, along.length(), sides, 1);
    geometry.applyQuaternion(
      new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        along.clone().normalize(),
      ),
    );
    const middle = from.addScaledVector(along, 0.5);
    return this.add(geometry, color, middle.x, middle.y, middle.z);
  }

  /** A flat round patch on the ground. */
  disc(r: number, color: number, x = 0, y = 0, z = 0, scale: Triple = NO_SCALE, sides = 24): this {
    return this.add(
      new THREE.CircleGeometry(r, sides).rotateX(-Math.PI / 2),
      color,
      x,
      y,
      z,
      NO_TURN,
      scale,
    );
  }
}

export const sculpt = (): Sculpt => new Sculpt();
