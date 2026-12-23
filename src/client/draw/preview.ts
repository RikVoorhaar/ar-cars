import * as THREE from 'three';
import type { VehicleDef } from '../../shared/vehicles/index.ts';
import { createVehicle } from '../vehicle/createVehicle.ts';

/** Shows a vehicle that drives in place and turns around slowly. Returns how to stop. */
export function showVehicle(
  canvas: HTMLCanvasElement,
  def: VehicleDef,
  drawing: TexImageSource,
): () => void {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8ecc8, 2.2));
  const sun = new THREE.DirectionalLight(0xfff4de, 2.1);
  sun.position.set(3, 7, 5);
  scene.add(sun);
  const vehicle = createVehicle(def, drawing, { lights: false });
  const table = new THREE.Group();
  const size = new THREE.Box3().setFromObject(vehicle.object);
  const middle = size.getCenter(new THREE.Vector3());
  vehicle.object.position.sub(middle);
  table.add(vehicle.object);
  scene.add(table);
  const radius = size.getSize(new THREE.Vector3()).length() / 2;
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);

  let frame = 0;
  let last = performance.now();
  let time = 0;
  const render = (now: number) => {
    frame = requestAnimationFrame(render);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    time += dt;
    const width = canvas.clientWidth || 1;
    const height = canvas.clientHeight || 1;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    if (
      canvas.width !== Math.round(width * ratio) ||
      canvas.height !== Math.round(height * ratio)
    ) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      const half = Math.tan(((camera.fov / 2) * Math.PI) / 180) * Math.min(1, camera.aspect);
      camera.position.set(0, 0.42, 1).setLength((radius * 1.05) / half);
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
    }
    // Starts with the side that was drawn on.
    table.rotation.y = -0.35 + Math.max(0, time - 0.8) * 0.9;
    vehicle.update(dt, dt * 1.4);
    renderer.render(scene, camera);
  };
  vehicle.hop();
  frame = requestAnimationFrame(render);
  return () => {
    cancelAnimationFrame(frame);
    vehicle.dispose();
    renderer.dispose();
    // Browsers allow only a few of these at a time.
    renderer.forceContextLoss();
  };
}
