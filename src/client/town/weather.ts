import * as THREE from 'three';
import type { Mood } from './mood.ts';
import { createRandom } from './random.ts';
import { AZIMUTH, ELEVATION, project, type Bounds, type View } from './view.ts';

/**
 * Rain, snow, leaves and petals between the camera and the town. The camera never turns, so they
 * are flat: every piece falls down the screen, and stays with the ground when the camera moves.
 */
interface Fall {
  /** How many at most. */
  count: number;
  /** World units per second along the screen, for a view of ordinary size. */
  speed: readonly [x: number, y: number];
  /** Half the size of a piece. */
  size: readonly [width: number, height: number];
  /** How far it swings from side to side, and how much it tumbles. */
  sway: number;
  tumble: number;
  colors: readonly number[];
  round: boolean;
  alpha: number;
  amount(mood: Mood): number;
}
const FALLS: readonly Fall[] = [
  {
    count: 420,
    speed: [-2.4, -19],
    size: [0.022, 0.42],
    sway: 0,
    tumble: 0,
    colors: [0xe8f6ff, 0xb9def8, 0xd3ecff],
    round: false,
    alpha: 0.72,
    amount: ({ weather }) => weather.rain,
  },
  {
    count: 460,
    speed: [-0.5, -2.2],
    size: [0.115, 0.115],
    sway: 0.5,
    tumble: 0,
    colors: [0xffffff],
    round: true,
    alpha: 0.95,
    amount: ({ weather }) => weather.snow,
  },
  {
    count: 130,
    speed: [3.4, -1.5],
    size: [0.17, 0.11],
    sway: 0.9,
    tumble: 3,
    colors: [0xe8642c, 0xf2a52c, 0xc8432f, 0xf7cf3a, 0xa0622d],
    round: true,
    alpha: 1,
    amount: ({ share, weather }) => share.autumn * (0.22 + 0.78 * weather.wind),
  },
  {
    count: 110,
    speed: [1.5, -1.1],
    size: [0.1, 0.065],
    sway: 0.9,
    tumble: 2.2,
    colors: [0xffb7d0, 0xffffff, 0xffd3e2],
    round: true,
    alpha: 1,
    amount: ({ share, weather }) =>
      share.spring * (1 - weather.rain) * (0.25 + 0.75 * weather.wind),
  },
];

const VERTEX = /* glsl */ `
uniform vec2 half_;     // of the view, in world units
uniform vec2 centre;    // of the view, on the endless screen
uniform vec2 box;       // that repeats
uniform vec2 speed;
uniform vec2 size;
uniform float sway;
uniform float tumble;
uniform float time;
uniform float zoom;
uniform vec4 calm;      // where nothing falls: min x, min z, max x, max z
attribute vec4 seed;
attribute vec3 tint;
varying vec3 vTint;
varying vec2 vUv;
void main() {
  vUv = position.xy;
  vTint = tint;
  float own = 0.75 + 0.5 * seed.w;
  vec2 at = seed.xy * box + speed * own * zoom * time;
  at.x += sway * zoom * sin(time * (0.8 + seed.z) + seed.w * 40.0);
  vec2 p = mod(at - centre, box) - box * 0.5;
  float a = seed.z * 6.283 + time * tumble * (seed.w - 0.3);
  vec2 corner = position.xy * size * own * zoom;
  if (tumble > 0.0) {
    corner.x *= 0.35 + 0.65 * abs(sin(time * (1.5 + seed.z * 2.0) + seed.w * 20.0));
    corner = mat2(cos(a), sin(a), -sin(a), cos(a)) * corner;
  } else if (sway == 0.0) corner.x -= corner.y * speed.x / -speed.y * -1.0;
  // The spot on the ground behind it.
  vec2 s = p + centre;
  float depth = -s.y / ${Math.sin(ELEVATION).toFixed(6)};
  float x = s.x * ${Math.sin(AZIMUTH).toFixed(6)} + depth * ${Math.cos(AZIMUTH).toFixed(6)};
  float z = -s.x * ${Math.cos(AZIMUTH).toFixed(6)} + depth * ${Math.sin(AZIMUTH).toFixed(6)};
  bool inside = x > calm.x && z > calm.y && x < calm.z && z < calm.w;
  gl_Position = inside ? vec4(2.0, 2.0, 2.0, 1.0) : vec4((p + corner) / half_, 0.0, 1.0);
}`;
const FRAGMENT = /* glsl */ `
uniform float alpha;
uniform float disc;
uniform float dim;
varying vec3 vTint;
varying vec2 vUv;
void main() {
  float r = dot(vUv, vUv);
  if (disc > 0.5 && r > 1.0) discard;
  // White on white would not be seen, so flakes have a blue rim.
  vec3 color = vTint * (disc > 0.5 && vTint.b > 0.99 ? mix(vec3(1.0), vec3(0.62, 0.74, 0.93), smoothstep(0.35, 0.95, r)) : vec3(1.0));
  gl_FragColor = vec4(color * dim, alpha);
  #include <colorspace_fragment>
}`;

/** The size of the pattern goes in steps, or it would rain sideways while zooming. */
const step = (v: number) => 1.5 ** Math.ceil(Math.log(v) / Math.log(1.5));

export class WeatherShow {
  readonly object = new THREE.Group();
  private readonly falls: {
    fall: Fall;
    mesh: THREE.Mesh;
    geometry: THREE.InstancedBufferGeometry;
  }[];
  private readonly shared = {
    half_: { value: new THREE.Vector2(1, 1) },
    centre: { value: new THREE.Vector2() },
    box: { value: new THREE.Vector2(1, 1) },
    time: { value: 0 },
    zoom: { value: 1 },
    dim: { value: 1 },
    calm: { value: new THREE.Vector4(0, 0, 0, 0) },
  };
  private readonly rainbow: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

  constructor(
    private readonly mood: Mood,
    calm: Bounds | null,
  ) {
    const random = createRandom(77);
    if (calm) this.shared.calm.value.set(calm.minX, calm.minZ, calm.maxX, calm.maxZ);
    this.falls = FALLS.map((fall) => {
      const geometry = new THREE.InstancedBufferGeometry();
      geometry.setAttribute(
        'position',
        new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
      );
      geometry.setIndex([0, 1, 2, 0, 2, 3]);
      const color = new THREE.Color();
      const seeds = Array.from({ length: fall.count * 4 }, () => random());
      const tints = Array.from({ length: fall.count }, (_, i) =>
        color.set(fall.colors[i % fall.colors.length]!).toArray(),
      ).flat();
      geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(seeds), 4));
      geometry.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(tints), 3));
      geometry.instanceCount = 0;
      const material = new THREE.ShaderMaterial({
        vertexShader: VERTEX,
        fragmentShader: FRAGMENT,
        uniforms: {
          ...this.shared,
          speed: { value: new THREE.Vector2(...fall.speed) },
          size: { value: new THREE.Vector2(...fall.size) },
          sway: { value: fall.sway },
          tumble: { value: fall.tumble },
          alpha: { value: fall.alpha },
          disc: { value: fall.round ? 1 : 0 },
        },
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.renderOrder = 3;
      mesh.visible = false;
      this.object.add(mesh);
      return { fall, mesh, geometry };
    });

    // Like a real one, it goes wherever you look.
    this.rainbow = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: { show: { value: 0 }, aspect: { value: 1 } },
        vertexShader: /* glsl */ `
varying vec2 vAt;
void main() { vAt = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
        fragmentShader: /* glsl */ `
uniform float show;
uniform float aspect;
varying vec2 vAt;
void main() {
  vec2 p = vec2(vAt.x * aspect, vAt.y + 0.9) / max(1.0, aspect * 0.95);
  float t = (length(p) - 1.02) / 0.34;
  if (t < 0.0 || t > 1.0) discard;
  float hue = 0.78 * (1.0 - t);
  vec3 color = clamp(abs(mod(hue * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
  float edge = smoothstep(0.0, 0.14, t) * smoothstep(1.0, 0.86, t);
  gl_FragColor = vec4(mix(color, vec3(1.0), 0.18), edge * 0.26 * show * smoothstep(-1.0, -0.2, vAt.y));
}`,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      }),
    );
    this.rainbow.frustumCulled = false;
    this.rainbow.renderOrder = 3;
    this.object.add(this.rainbow);
  }

  update(dt: number, view: Pick<View, 'width' | 'height' | 'scale' | 'target'>): void {
    const { shared, mood } = this;
    const halfWidth = view.width / 2 / view.scale;
    const halfHeight = view.height / 2 / view.scale;
    // From far away they are larger and faster, as if nearer to the camera.
    const zoom = Math.sqrt(step(Math.max(halfWidth, halfHeight)) / 11);
    shared.half_.value.set(halfWidth, halfHeight);
    const side = step(2 * Math.max(halfWidth, halfHeight) + 2);
    shared.box.value.set(side, side);
    const { x, y } = project(view.target.x, 0, view.target.z);
    shared.centre.value.set(x, -y);
    shared.zoom.value = zoom;
    shared.time.value = (shared.time.value + dt) % 3600;
    shared.dim.value = 1 - 0.45 * mood.dark;
    // A tall or wide screen shows less of the square, so it needs no more pieces than another one.
    for (const { fall, mesh, geometry } of this.falls) {
      const amount = fall.amount(mood);
      geometry.instanceCount = Math.round(fall.count * amount);
      mesh.visible = geometry.instanceCount > 0;
    }
    const { uniforms } = this.rainbow.material;
    uniforms.show!.value = mood.weather.rainbow * (1 - mood.dark);
    uniforms.aspect!.value = view.width / view.height;
    this.rainbow.visible = uniforms.show!.value > 0;
  }

  dispose(): void {
    for (const { mesh, geometry } of this.falls) {
      geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
    this.rainbow.geometry.dispose();
    this.rainbow.material.dispose();
  }
}
