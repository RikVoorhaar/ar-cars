import * as THREE from 'three';
import { playFanfare, playPop } from '../audio.ts';
import type { Vehicle } from '../vehicle/types.ts';
import { Clouds } from './clouds.ts';
import { Effects } from './effects.ts';
import { frameTown, type Framing } from './framing.ts';
import { createNetwork } from './network.ts';
import { createScenery, GROUND_COLOR, isPaved } from './scenery.ts';
import { Traffic } from './traffic.ts';
import type { Town, TownCallbacks } from './types.ts';

const MAX_PIXEL_RATIO = 2;
/** A touch this close to a car, in CSS pixels, still counts as touching it. */
const TOUCH_RADIUS = 44;
const CAMERA_DISTANCE = 70;
const MAX_SHADOWS = 64;

interface Resident {
  vehicle: Vehicle;
  height: number;
  /** Distance driven at the last frame. */
  travelled: number;
  /** Still has to come out of the tunnel to a fanfare. */
  arriving: boolean;
}

/** The town adds its own sounds only for what happens in it: arrivals and taps on the ground. */
export function createTown(canvas: HTMLCanvasElement, callbacks: TownCallbacks): Town {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
  });
  renderer.setClearColor(GROUND_COLOR);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const network = createNetwork();
  const traffic = new Traffic(network, Math.floor(Math.random() * 2 ** 32));
  const residents = new Map<string, Resident>();

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 200);
  const scenery = createScenery(network);
  const effects = new Effects();
  const clouds = new Clouds();
  const shadows = createCarShadows();
  scene.add(scenery.object, effects.object, clouds.object, shadows);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8ecc8, 1.9));
  const sun = new THREE.DirectionalLight(0xfff4de, 2.1);
  sun.position.set(9, 26, 14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 2.5;
  sun.shadow.normalBias = 0.03;
  sun.shadow.intensity = 0.55;
  Object.assign(sun.shadow.camera, {
    left: -25,
    right: 25,
    top: 19,
    bottom: -19,
    near: 5,
    far: 60,
  });
  scene.add(sun);

  const inset = createInsetProbe();
  let framing: Framing;
  let view = { middle: 0, width: 1, top: 1, band: 0 };
  let size = { width: 0, height: 0, ratio: 0 };

  function resize(): void {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    if (width === size.width && height === size.height && ratio === size.ratio) return;
    size = { width, height, ratio };
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    framing = frameTown({ width, height, inset: inset.read() });
    const { azimuth, elevation, scale, originX, originY } = framing;
    camera.position
      .set(
        Math.cos(azimuth) * Math.cos(elevation),
        Math.sin(elevation),
        Math.sin(azimuth) * Math.cos(elevation),
      )
      .multiplyScalar(CAMERA_DISTANCE);
    camera.lookAt(0, 0, 0);
    camera.left = -originX / scale;
    camera.right = (width - originX) / scale;
    camera.top = originY / scale;
    camera.bottom = (originY - height) / scale;
    // The countryside in front of and behind the camera's target plane must not be clipped.
    camera.near = -60;
    camera.far = 220;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    view = {
      middle: (camera.left + camera.right) / 2,
      width: width / scale,
      top: camera.top,
      band: camera.top - 11,
    };
  }

  /** Position on the canvas in CSS pixels. */
  function toScreen(point: THREE.Vector3): { x: number; y: number } {
    const p = point.clone().project(camera);
    return { x: ((p.x + 1) / 2) * size.width, y: ((1 - p.y) / 2) * size.height };
  }

  function carAt(x: number, y: number): string | null {
    let nearest: string | null = null;
    let best = TOUCH_RADIUS;
    for (const [id, { vehicle, height }] of residents) {
      const { object, length } = vehicle;
      if (
        !object.parent ||
        object.position.x < network.lanes[network.entrance]!.path.pointAt(network.tunnelMouth).x - 1
      )
        continue;
      // Distance to the line through the middle of the car, from bumper to bumper.
      const reach = Math.max(0, length / 2 - 0.4);
      const nose = new THREE.Vector3(reach, 0, 0).applyQuaternion(object.quaternion);
      const centre = object.position.clone().setY(height / 2);
      const a = toScreen(centre.clone().add(nose));
      const b = toScreen(centre.sub(nose));
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const t = Math.min(
        1,
        Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)),
      );
      const distance = Math.hypot(a.x + dx * t - x, a.y + dy * t - y);
      if (distance < best) {
        best = distance;
        nearest = id;
      }
    }
    return nearest;
  }

  const raycaster = new THREE.Raycaster();
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function onPointerDown(event: PointerEvent): void {
    event.preventDefault();
    if (paused) return;
    const box = canvas.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    const id = carAt(x, y);
    if (id !== null) {
      const { vehicle, height } = residents.get(id)!;
      vehicle.hop();
      effects.sparkle(vehicle.object.position.clone().setY(height + 0.2));
      callbacks.onCarTap(id);
      return;
    }
    raycaster.setFromCamera(
      new THREE.Vector2((x / size.width) * 2 - 1, 1 - (y / size.height) * 2),
      camera,
    );
    const spot = raycaster.ray.intersectPlane(ground, new THREE.Vector3());
    if (!spot) return;
    if (isPaved(spot.x, spot.z)) effects.puff(spot.setY(0.2));
    else effects.flower(spot.setY(0.12));
    playPop();
  }

  let paused = false;
  let disposed = false;
  let frame = 0;
  let last = 0;

  function render(now: number): void {
    frame = requestAnimationFrame(render);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    resize();
    traffic.step(dt);
    moveCars(dt);
    scenery.update(dt);
    effects.update(dt);
    clouds.update(dt, camera, view.middle, view.width, view.top, view.band);
    if (!renderer.getContext().isContextLost()) renderer.render(scene, camera);
  }

  const matrix = new THREE.Matrix4();
  function moveCars(dt: number): void {
    let shadow = 0;
    for (const [id, resident] of residents) {
      const { vehicle } = resident;
      const car = traffic.get(id);
      const pose = traffic.pose(id);
      if (!car || !pose) continue; // still waiting for a gap
      if (!vehicle.object.parent) scene.add(vehicle.object);
      vehicle.object.position.set(pose.x, 0, pose.z);
      vehicle.object.rotation.y = Math.atan2(-pose.hz, pose.hx);
      vehicle.update(dt, car.travelled - resident.travelled);
      resident.travelled = car.travelled;
      if (shadow < MAX_SHADOWS) {
        vehicle.object.updateMatrix();
        matrix.makeScale(vehicle.length, resident.height, 1).premultiply(vehicle.object.matrix);
        shadows.setMatrixAt(shadow++, matrix);
      }
      if (
        resident.arriving &&
        (car.lane.id !== network.entrance || car.s > network.tunnelMouth + 0.4)
      ) {
        resident.arriving = false;
        effects.confetti(new THREE.Vector3(pose.x + pose.hx * car.length * 0.5, 1.6, pose.z));
        playFanfare();
      }
    }
    shadows.count = shadow;
    shadows.instanceMatrix.needsUpdate = true;
  }

  function start(): void {
    cancelAnimationFrame(frame);
    last = performance.now();
    frame = requestAnimationFrame(render);
  }

  function removeCar(id: string): void {
    const resident = residents.get(id);
    if (!resident) return;
    residents.delete(id);
    traffic.remove(id);
    const { object } = resident.vehicle;
    if (object.parent) effects.puff(object.position.clone().setY(0.5));
    object.removeFromParent();
    resident.vehicle.dispose();
  }

  // Browser gestures (scroll, pinch, double tap, long press) are off on the canvas.
  const listeners = new AbortController();
  const block = (event: Event) => event.preventDefault();
  canvas.style.touchAction = 'none';
  canvas.style.userSelect = 'none';
  canvas.style.setProperty('-webkit-user-select', 'none');
  canvas.style.setProperty('-webkit-touch-callout', 'none');
  canvas.style.setProperty('-webkit-tap-highlight-color', 'transparent');
  const options = { signal: listeners.signal, passive: false };
  canvas.addEventListener('pointerdown', onPointerDown, options);
  for (const type of [
    'touchstart',
    'touchmove',
    'gesturestart',
    'gesturechange',
    'contextmenu',
    'dblclick',
    'wheel',
  ]) {
    canvas.addEventListener(type, block, options);
  }

  resize();
  start();

  return {
    addCar(id, vehicle, { entrance = false } = {}) {
      if (disposed) return;
      removeCar(id);
      const height =
        new THREE.Box3().setFromObject(vehicle.object).max.y - vehicle.object.position.y;
      // Simple stand-ins cast all car shadows in a single draw call; receiving them would darken
      // the drawings.
      vehicle.object.traverse((o) => {
        o.castShadow = o.receiveShadow = false;
      });
      residents.set(id, {
        vehicle,
        height: Number.isFinite(height) ? height : 1,
        travelled: 0,
        arriving: entrance,
      });
      traffic.add(id, vehicle.length, { entrance });
    },
    removeCar,
    setPaused(value) {
      if (disposed || value === paused) return;
      paused = value;
      if (paused) cancelAnimationFrame(frame);
      else start();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      paused = true;
      cancelAnimationFrame(frame);
      listeners.abort();
      for (const id of [...residents.keys()]) removeCar(id);
      scenery.dispose();
      effects.dispose();
      clouds.dispose();
      shadows.geometry.dispose();
      (shadows.material as THREE.Material).dispose();
      shadows.dispose();
      sun.dispose();
      inset.remove();
      renderer.dispose();
    },
  };
}

/** Car-like shapes that are only drawn into the shadow map: a body and a cabin, 1 long and 1 high. */
function createCarShadows(): THREE.InstancedMesh {
  const profile = new THREE.Shape()
    .moveTo(-0.5, 0.12)
    .lineTo(0.5, 0.12)
    .lineTo(0.5, 0.55)
    .lineTo(0.3, 0.62)
    .lineTo(0.15, 1)
    .lineTo(-0.4, 1)
    .lineTo(-0.5, 0.6)
    .closePath();
  const geometry = new THREE.ExtrudeGeometry(profile, {
    depth: 0.86,
    bevelEnabled: false,
  }).translate(0, 0, -0.43);
  const material = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const mesh = new THREE.InstancedMesh(geometry, material, MAX_SHADOWS);
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  mesh.count = 0;
  return mesh;
}

/** Reads the safe area insets, which only CSS knows. */
function createInsetProbe() {
  const probe = document.createElement('div');
  probe.style.cssText =
    'position:fixed;visibility:hidden;pointer-events:none;width:0;height:0;' +
    'padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.body.append(probe);
  return {
    read() {
      const s = getComputedStyle(probe);
      const px = (v: string) => Number.parseFloat(v) || 0;
      return {
        top: px(s.paddingTop),
        right: px(s.paddingRight),
        bottom: px(s.paddingBottom),
        left: px(s.paddingLeft),
      };
    },
    remove: () => probe.remove(),
  };
}
