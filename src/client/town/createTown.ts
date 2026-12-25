import * as THREE from 'three';
import { playFanfare, playLifeSound, playPop } from '../audio.ts';
import type { Vehicle } from '../vehicle/types.ts';
import { Atmosphere } from './atmosphere.ts';
import { Clouds } from './clouds.ts';
import { Critters } from './critters.ts';
import { Effects } from './effects.ts';
import { Gestures } from './gestures.ts';
import { annexes } from './annexes.ts';
import { LAYOUT } from './layout.ts';
import type { TapTarget } from './layoutTypes.ts';
import { createLife } from './life/createLife.ts';
import { Mood } from './mood.ts';
import { createNetwork } from './network.ts';
import { Quality } from './quality.ts';
import { createScenery, isPaved } from './scenery.ts';
import { roadHeight } from './race.ts';
import { isInSpooky } from './spooky.ts';
import { Traffic } from './traffic.ts';
import type { Town, TownCallbacks } from './types.ts';
import { nightfall } from '../vehicle/nightLights.ts';
import { AZIMUTH, ELEVATION, View } from './view.ts';
import { WeatherShow } from './weather.ts';

/** A touch this close to a car or something else that reacts, in CSS pixels, still hits it. */
const TOUCH_RADIUS = 36;
/** The animals to collect are at least this large for a finger. */
const CRITTER_RADIUS = 26;
/** How long the camera stays with a new car once it has left the tunnel, in seconds. */
const FOLLOW_SECONDS = 6;
/** The same for a new train, from the moment it was scanned. */
const ARRIVAL_SECONDS = 20;
/** Trains in a tunnel are deeper than this; boats and the whale are not. */
const UNDERGROUND = -1.6;
const CAMERA_DISTANCE = 70;
const MAX_SHADOWS = 64;
const TRAIL_EVERY = 0.12;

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
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const mood = new Mood();
  const atmosphere = new Atmosphere(mood);
  const network = createNetwork();
  const traffic = new Traffic(network, Math.floor(Math.random() * 2 ** 32));
  const residents = new Map<string, Resident>();

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 200);
  const scenery = createScenery(network, mood);
  const effects = new Effects();
  const clouds = new Clouds(LAYOUT.bounds);
  const life = createLife(LAYOUT, effects, traffic, mood, scenery.wild);
  const weather = new WeatherShow(mood, LAYOUT.spooky?.bounds ?? null);
  const shadows = createCarShadows();
  const critters = new Critters(
    LAYOUT.perches,
    (at, kind) => {
      effects.sparkle(at);
      playLifeSound('twinkle', String(kind));
      callbacks.onCritter(kind);
    },
    mood,
  );
  scene.add(critters.object, weather.object);
  scene.add(scenery.object, effects.object, clouds.object, life.object, shadows);

  const { sun } = atmosphere;
  scene.add(atmosphere.sky);
  const sunDirection = new THREE.Vector3(9, 26, 14);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 2.5;
  sun.shadow.normalBias = 0.03;
  sun.shadow.intensity = 0.55;
  scene.add(sun, sun.target);

  const view = new View(LAYOUT.bounds, LAYOUT.port.roam, ...annexes(LAYOUT));
  const facing = new THREE.Vector3(
    Math.cos(AZIMUTH) * Math.cos(ELEVATION),
    Math.sin(ELEVATION),
    Math.sin(AZIMUTH) * Math.cos(ELEVATION),
  );
  let pixelRatio = 0;
  const quality = new Quality();
  let frames = 0;

  function resize(): void {
    const width = canvas.clientWidth || window.innerWidth;
    const height = canvas.clientHeight || window.innerHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, quality.pixelRatio);
    if (width === view.width && height === view.height && ratio === pixelRatio) return;
    pixelRatio = ratio;
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    view.resize(width, height);
  }

  function placeCamera(): void {
    const { x, z } = view.target;
    const halfWidth = view.width / 2 / view.scale;
    const halfHeight = view.height / 2 / view.scale;
    camera.position.set(x, 0, z).addScaledVector(facing, CAMERA_DISTANCE);
    camera.lookAt(x, 0, z);
    camera.left = -halfWidth;
    camera.right = halfWidth;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    // The countryside in front of and behind the camera's target plane must not be clipped.
    camera.near = -60;
    camera.far = 220;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    placeSun(x, z, Math.hypot(halfWidth, halfHeight / Math.sin(ELEVATION)));
  }

  /** Shadows only cover what is visible. Moving in whole texels keeps their edges from crawling. */
  const sunRight = new THREE.Vector3(0, 1, 0).cross(sunDirection).normalize();
  const sunUp = sunDirection.clone().cross(sunRight).normalize();
  const sunTarget = new THREE.Vector3();
  let shadowReach = 0;
  function placeSun(x: number, z: number, radius: number): void {
    // Sizes come in steps, so that zooming does not make the shadows shimmer all the time.
    const reach = Math.min(48, 1.25 ** Math.ceil(Math.log(radius + 3) / Math.log(1.25)));
    const { camera: eye, mapSize } = sun.shadow;
    if (reach !== shadowReach) {
      shadowReach = reach;
      Object.assign(eye, { left: -reach, right: reach, top: reach, bottom: -reach });
      Object.assign(eye, { near: 1, far: 160 });
      eye.updateProjectionMatrix();
    }
    const texel = (2 * reach) / mapSize.x;
    sunTarget.set(x, 0, z);
    const alongRight = sunTarget.dot(sunRight);
    const alongUp = sunTarget.dot(sunUp);
    sunTarget
      .addScaledVector(sunRight, Math.round(alongRight / texel) * texel - alongRight)
      .addScaledVector(sunUp, Math.round(alongUp / texel) * texel - alongUp);
    sun.target.position.copy(sunTarget);
    sun.position.copy(sunTarget).addScaledVector(sunDirection, 80 / sunDirection.length());
  }

  /** The nearest car and how far away it is, in CSS pixels. */
  function carAt(x: number, y: number): { id: string; distance: number } | null {
    let nearest: { id: string; distance: number } | null = null;
    let best = TOUCH_RADIUS;
    for (const [id, { vehicle, height }] of residents) {
      const { object, length } = vehicle;
      if (
        !object.parent ||
        // Still in the tunnel; the racing area lies further to the north.
        (object.position.z > -20 &&
          object.position.x <
            network.lanes[network.entrance]!.path.pointAt(network.tunnelMouth).x - 1)
      )
        continue;
      // Distance to the line through the middle of the car, from bumper to bumper.
      const reach = Math.max(0, length / 2 - 0.4);
      const nose = new THREE.Vector3(reach, 0, 0).applyQuaternion(object.quaternion);
      const centre = object.position.clone().setY(object.position.y + height / 2);
      const a = view.toScreen(...centre.clone().add(nose).toArray());
      const b = view.toScreen(...centre.sub(nose).toArray());
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const t = Math.min(
        1,
        Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)),
      );
      const distance = Math.hypot(a.x + dx * t - x, a.y + dy * t - y);
      if (distance < best) {
        best = distance;
        nearest = { id, distance };
      }
    }
    return nearest;
  }

  /** Whatever reacts to touch nearest to this point; inside its own outline counts as distance 0. */
  function targetAt(x: number, y: number): { target: TapTarget; distance: number } | null {
    let nearest: { target: TapTarget; distance: number } | null = null;
    let best = TOUCH_RADIUS;
    let bestMiddle = Infinity;
    const consider = (target: TapTarget, least: number) => {
      if (target.off) return;
      const { position, radius } = target;
      if (position.y < UNDERGROUND) return;
      const p = view.toScreen(position.x, position.y, position.z);
      const middle = Math.hypot(p.x - x, p.y - y);
      const distance = Math.max(0, middle - Math.max(least, radius * view.scale));
      if (distance > best || (distance === best && middle >= bestMiddle)) return;
      best = distance;
      bestMiddle = middle;
      nearest = { target, distance };
    };
    for (const target of critters.targets) consider(target, CRITTER_RADIUS);
    // They are small and what they sit on often reacts as well, so a hit is a hit.
    if (nearest && best === 0) return nearest;
    for (const target of life.targets) consider(target, 0);
    return nearest;
  }

  function onTap(x: number, y: number): void {
    if (paused) return;
    const car = carAt(x, y);
    const other = targetAt(x, y);
    // Cars are why we are here, so they win unless the finger is clearly on something else.
    if (car && (!other || car.distance <= Math.max(16, other.distance))) {
      const { vehicle, height } = residents.get(car.id)!;
      vehicle.hop();
      traffic.boost(car.id);
      const { position } = vehicle.object;
      effects.sparkle(position.clone().setY(position.y + height + 0.2));
      callbacks.onCarTap(car.id);
      return;
    }
    if (other) {
      const { target } = other;
      target.tap();
      if (target.follow) gestures.travel(() => target.position);
      return;
    }
    const ground = view.groundAt(x, y);
    const spot = new THREE.Vector3(ground.x, 0.2, ground.z);
    const paved = isPaved(ground.x, ground.z);
    // It never snows in the Halloween neighborhood.
    const snowy = mood.season === 'winter' && !isInSpooky(ground.x, ground.z);
    if (snowy && life.snow(ground.x, ground.z, !paved)) return;
    if (paved || snowy) effects.puff(spot);
    else effects.flower(spot.setY(0.12));
    playPop();
  }

  /** Let the camera wait at the tunnel for a new car and then drive along for a bit. */
  function watchArrival(id: string): void {
    const mouth = network.lanes[network.entrance]!.path.pointAt(network.tunnelMouth);
    let since = Infinity;
    gestures.watch(() => {
      const resident = residents.get(id);
      if (!resident) return null;
      if (resident.arriving) return mouth;
      if (since === Infinity) since = performance.now();
      if (performance.now() - since > FOLLOW_SECONDS * 1000) return null;
      return resident.vehicle.object.position;
    }, 30);
  }

  let paused = false;
  let disposed = false;
  let frame = 0;
  let last = 0;

  function render(now: number): void {
    frame = requestAnimationFrame(render);
    quality.sample(now - last);
    renderer.shadowMap.autoUpdate = quality.shadowsDue(frames++);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    resize();
    mood.update(dt);
    atmosphere.update();
    renderer.setClearColor(atmosphere.far);
    nightfall.value = mood.dark;
    traffic.step(dt);
    moveCars(dt);
    scenery.update(dt);
    effects.update(dt);
    life.update(dt);
    critters.update(dt);
    gestures.update(dt);
    placeCamera();
    clouds.update(dt, camera);
    weather.update(dt, view);
    if (!renderer.getContext().isContextLost()) renderer.render(scene, camera);
  }

  /** The first view is of a car, not of an empty street. */
  let greeted = false;
  /** Seconds left of a celebration, and until all cars drop their next confetti. */
  let party = 0;
  let nextTrail = 0;
  const matrix = new THREE.Matrix4();
  /** Confetti behind any car, the race cars included. */
  function leaveTrail(id: string): void {
    const pose = traffic.pose(id);
    if (!pose) return;
    const tail = traffic.get(id)!.length * 0.45;
    const x = pose.x - pose.hx * tail;
    const z = pose.z - pose.hz * tail;
    effects.trail(new THREE.Vector3(x, roadHeight(x, z) + 0.8, z));
  }
  function moveCars(dt: number): void {
    let shadow = 0;
    party = Math.max(0, party - dt);
    nextTrail = Math.max(0, nextTrail - dt);
    if (party > 0 && nextTrail === 0) {
      nextTrail = TRAIL_EVERY;
      for (const { id } of traffic.driving) leaveTrail(id);
      // Everything the camera can travel along with: the trains and the boats.
      for (const { follow, position } of life.targets)
        if (follow && position.y > UNDERGROUND && Math.random() < 0.35) effects.trail(position);
    }
    for (const [id, resident] of residents) {
      const { vehicle } = resident;
      const car = traffic.get(id);
      const pose = traffic.pose(id);
      if (!car || !pose) continue; // still waiting for a gap
      if (!vehicle.object.parent) scene.add(vehicle.object);
      // Over the bridge it follows the slopes.
      const reach = car.length * 0.28;
      const front = roadHeight(pose.x + pose.hx * reach, pose.z + pose.hz * reach);
      const back = roadHeight(pose.x - pose.hx * reach, pose.z - pose.hz * reach);
      vehicle.object.position.set(pose.x, (front + back) / 2, pose.z);
      vehicle.object.rotation.z = Math.atan2(front - back, 2 * reach);
      vehicle.object.rotation.y = Math.atan2(-pose.hz, pose.hx);
      vehicle.update(dt, car.travelled - resident.travelled);
      resident.travelled = car.travelled;
      if (!greeted) {
        greeted = true;
        if (!gestures.used) view.lookAt(pose);
      }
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
    quality.settle();
    frame = requestAnimationFrame(render);
  }

  function removeCar(id: string): void {
    life.trains.remove(id);
    life.boats.remove(id);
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
  const gestures = new Gestures(canvas, view, onTap, listeners.signal);
  for (const type of [
    'touchstart',
    'touchmove',
    'gesturestart',
    'gesturechange',
    'contextmenu',
    'dblclick',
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
      if (entrance) watchArrival(id);
    },
    addTrain(id, cars, rail, { entrance = false } = {}) {
      if (disposed) return;
      removeCar(id);
      life.trains.add(id, cars, rail, { entrance, onTap: () => callbacks.onCarTap(id) });
      if (entrance) gestures.watch(() => life.trains.locate(id), ARRIVAL_SECONDS);
    },
    coupleTrains: (plan) => life.trains.couple(plan),
    addBoat(id, vehicle, { entrance = false } = {}) {
      if (disposed) return;
      removeCar(id);
      life.boats.add(id, vehicle, { entrance, onTap: () => callbacks.onCarTap(id) });
      if (entrance) gestures.watch(() => life.boats.locate(id), ARRIVAL_SECONDS);
    },
    removeCar,
    setClimate: (state, offset) => mood.set(state, offset),
    visit(id) {
      const where = () =>
        residents.get(id)?.vehicle.object.position ??
        life.trains.locate(id) ??
        life.boats.locate(id);
      gestures.travel(where, FOLLOW_SECONDS);
    },
    showCritter() {
      const { x, z } = view.target;
      const spot = critters.nearest(x, z)?.clone();
      if (spot) gestures.travel(() => spot, 2.5);
    },
    celebrate(seconds) {
      party = seconds;
      traffic.rush(seconds);
      life.rush(seconds);
      for (const { vehicle, height } of residents.values()) {
        if (!vehicle.object.parent) continue;
        vehicle.hop();
        effects.sparkle(vehicle.object.position.clone().setY(vehicle.object.position.y + height));
      }
    },
    setPaused(value) {
      if (disposed || value === paused) return;
      paused = value;
      gestures.reset();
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
      weather.dispose();
      life.dispose();
      critters.dispose();
      shadows.geometry.dispose();
      (shadows.material as THREE.Material).dispose();
      shadows.dispose();
      sun.dispose();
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
