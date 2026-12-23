import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LAYOUT } from '../src/client/town/layout.ts';
import { SITE_SIZES, type SiteId } from '../src/client/town/layoutTypes.ts';
import { createNetwork } from '../src/client/town/network.ts';
import { isRiver, PLAN, RIVER } from '../src/client/town/plan.ts';
import { createScenery, isPaved } from '../src/client/town/scenery.ts';
import { covers, surfaceAt } from '../src/client/town/scenery/ground.ts';
import { HILL } from '../src/client/town/scenery/landmarks.ts';

const network = createNetwork();
const { sites, buildings, railway, walkways, river, bounds } = LAYOUT;
const siteList = Object.entries(sites);
const RAILWAY_HALF_WIDTH = 0.8;

interface Rect {
  x: number;
  z: number;
  width: number;
  depth: number;
  turn: number;
}
/** Points all over a rectangle, its edge included. */
function spots(r: Rect): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = [];
  const n = 16;
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n; j++) {
      const u = (i / n - 0.5) * r.width;
      const v = (j / n - 0.5) * r.depth;
      out.push({
        x: r.x + u * Math.cos(r.turn) + v * Math.sin(r.turn),
        z: r.z - u * Math.sin(r.turn) + v * Math.cos(r.turn),
      });
    }
  return out;
}
const toRailway = (p: { x: number; z: number }) =>
  Math.min(...railway.map((r) => Math.hypot(r.x - p.x, r.z - p.z)));

/** Corners of everything that stands on the ground. */
const scenery = createScenery(network);
const meshes = scenery.object.children as THREE.Mesh<THREE.BufferGeometry>[];
const vertices = meshes
  .filter((m) => m.name !== 'ground' && m.name !== 'sails')
  .flatMap((m) => {
    const p = m.geometry.getAttribute('position');
    return Array.from({ length: p.count }, (_, i) => ({
      x: p.getX(i),
      y: p.getY(i),
      z: p.getZ(i),
    }));
  });

describe('layout', () => {
  it.each(siteList)('keeps the site for the %s free', (id, site) => {
    const [width, depth] = SITE_SIZES[id as SiteId];
    expect(site.width).toBeGreaterThanOrEqual(width);
    expect(site.depth).toBeGreaterThanOrEqual(depth);
    // The map of the ground has cells of 0.2, hence the small margin.
    for (const p of spots({ ...site, width: site.width - 0.2, depth: site.depth - 0.2 })) {
      expect(surfaceAt(p.x, p.z), `${p.x}, ${p.z}`).toBe('grass');
    }
    for (const p of spots(site)) {
      expect(isRiver(p.x, p.z)).toBe(false);
      expect(toRailway(p)).toBeGreaterThan(RAILWAY_HALF_WIDTH);
      expect(buildings.some((b) => covers(b, p.x, p.z))).toBe(false);
      expect(siteList.some(([other, s]) => other !== id && covers(s, p.x, p.z))).toBe(false);
      expect(p.x > bounds.minX && p.x < bounds.maxX).toBe(true);
      expect(p.z > bounds.minZ && p.z < bounds.maxZ).toBe(true);
    }
    const inside = vertices.filter((v) => v.y > site.y + 0.02 && covers(site, v.x, v.z, -0.05));
    expect(inside.slice(0, 3)).toEqual([]);
  });

  it('draws the listed buildings, and nothing else where they are', () => {
    for (const b of buildings) {
      const near = vertices.filter((v) => covers(b, v.x, v.z, 0.05));
      expect(Math.max(...near.map((v) => v.y))).toBeGreaterThan(b.height - 0.06);
      // Its walls reach the listed width and depth.
      const box = new THREE.Box2().setFromPoints(near.map((v) => new THREE.Vector2(v.x, v.z)));
      const size = box.getSize(new THREE.Vector2());
      const [w, d] = Math.abs(Math.sin(b.turn)) > 0.5 ? [b.depth, b.width] : [b.width, b.depth];
      expect(size.x).toBeGreaterThan(w - 0.1);
      expect(size.y).toBeGreaterThan(d - 0.1);
      for (const p of spots(b)) {
        expect(surfaceAt(p.x, p.z)).toBe('grass');
        expect(isRiver(p.x, p.z)).toBe(false);
        expect(toRailway(p)).toBeGreaterThan(RAILWAY_HALF_WIDTH);
        expect(buildings.some((o) => o !== b && covers(o, p.x, p.z))).toBe(false);
      }
    }
  });

  it('keeps walkers on the sidewalk, with nothing in their way', () => {
    expect(walkways.length).toBeGreaterThan(6);
    for (const { points, y } of walkways) {
      const line = points.flatMap((a, i) => {
        const b = points[(i + 1) % points.length]!;
        const length = Math.hypot(b.x - a.x, b.z - a.z);
        expect(length).toBeGreaterThan(0.01);
        const n = Math.ceil(length / 0.25);
        return Array.from({ length: n }, (_, k) => ({
          x: a.x + ((b.x - a.x) * k) / n,
          z: a.z + ((b.z - a.z) * k) / n,
        }));
      });
      for (const p of line) {
        // The map of the ground is coarse, so look for sidewalk within one of its cells.
        const around = [0, 1, 2, 3].map((k) => (k * Math.PI) / 2);
        expect(
          surfaceAt(p.x, p.z) === 'sidewalk' ||
            around.some(
              (a) => surfaceAt(p.x + Math.cos(a) * 0.2, p.z + Math.sin(a) * 0.2) === 'sidewalk',
            ),
          `${p.x}, ${p.z}`,
        ).toBe(true);
      }
      const close = vertices.filter(
        (v) =>
          v.y > y + 0.05 && v.y < 0.95 && line.some((p) => Math.hypot(p.x - v.x, p.z - v.z) < 0.18),
      );
      expect(close.slice(0, 3)).toEqual([]);
    }
  });

  it('keeps the railway away from streets, and free for the train', () => {
    const inHill = (p: { x: number; z: number }) =>
      ((p.x - HILL.x) / HILL.width) ** 2 + ((p.z - HILL.z) / HILL.depth) ** 2 < 1.3;
    railway.forEach((p, i) => {
      const q = railway[(i + 1) % railway.length]!;
      expect(Math.hypot(q.x - p.x, q.z - p.z)).toBeLessThan(0.7);
      if (inHill(p)) {
        // Only the hidden start of the entrance road is near, inside the hill.
        expect(p.x).toBeLessThan(PLAN.tunnelX - 2);
        return;
      }
      for (let a = 0; a < 6; a++) {
        expect(surfaceAt(p.x + Math.cos(a), p.z + Math.sin(a))).toBe('grass');
      }
    });
    const close = vertices.filter(
      (v) => v.y > 0.08 && v.y < 1.6 && !inHill(v) && toRailway(v) < RAILWAY_HALF_WIDTH,
    );
    expect(close.slice(0, 3)).toEqual([]);
    expect(railway[LAYOUT.station]!.z).toBeGreaterThan(20);
  });

  it('bends the railway gently', () => {
    const n = railway.length;
    for (let i = 0; i < n; i++) {
      const [a, b, c] = [railway[i]!, railway[(i + 2) % n]!, railway[(i + 4) % n]!];
      const u = Math.atan2(b.z - a.z, b.x - a.x);
      const v = Math.atan2(c.z - b.z, c.x - b.x);
      const turn = Math.abs(Math.atan2(Math.sin(v - u), Math.cos(v - u)));
      if (turn > 0.01) expect(Math.hypot(c.x - b.x, c.z - b.z) / turn).toBeGreaterThan(4);
    }
  });

  it('has a river that a boat can follow', () => {
    for (const p of river.points) {
      expect(p.y).toBe(RIVER.level);
      const close = vertices.filter(
        (v) => v.y > p.y + 0.05 && v.y < p.y + 0.85 && Math.hypot(v.x - p.x, v.z - p.z) < 0.9,
      );
      expect(close.slice(0, 3)).toEqual([]);
    }
  });

  it('knows where the pavement is', () => {
    for (const lane of network.lanes) {
      for (let s = 0; s <= lane.path.length; s += 0.5) {
        const p = lane.path.pointAt(s);
        expect(surfaceAt(p.x, p.z)).toBe('road');
        expect(isPaved(p.x, p.z)).toBe(true);
      }
    }
    expect(isPaved(sites.square.x, sites.square.z)).toBe(false);
  });
});

describe('scenery', () => {
  it('is light enough for a phone', () => {
    const triangles = meshes.reduce((n, m) => n + m.geometry.getIndex()!.count / 3, 0);
    console.log(`${Math.round(triangles)} triangles in ${meshes.length} meshes`);
    expect(meshes.length).toBeLessThanOrEqual(12);
    expect(triangles).toBeLessThan(150_000);
    for (const mesh of meshes) {
      mesh.geometry.computeBoundingBox();
      expect(mesh.geometry.boundingSphere!.radius).toBeGreaterThan(1);
      const values = mesh.geometry.getAttribute('position').array as Float32Array;
      expect(values.every(Number.isFinite)).toBe(true);
    }
  });
});
