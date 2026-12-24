import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LAYOUT, METRO_PORTALS } from '../src/client/town/layout.ts';
import { SITE_SIZES, type RailLine, type SiteId } from '../src/client/town/layoutTypes.ts';
import { createNetwork } from '../src/client/town/network.ts';
import { FARM_ROAD, OVERPASS, isRiver, PLAN, RIVER } from '../src/client/town/plan.ts';
import { isOnBridge, RACE } from '../src/client/town/race.ts';
import { createScenery, isPaved } from '../src/client/town/scenery.ts';
import { covers, surfaceAt } from '../src/client/town/scenery/ground.ts';
import { HILL } from '../src/client/town/scenery/landmarks.ts';
import { PILLARS } from '../src/client/town/scenery/lines.ts';
import { AZIMUTH, ELEVATION } from '../src/client/town/view.ts';

const network = createNetwork();
const { sites, buildings, railway, walkways, river, bounds, rails, crossings, railYard, perches } =
  LAYOUT;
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
const near = (line: readonly { x: number; z: number }[], p: { x: number; z: number }) =>
  Math.min(...line.map((r) => Math.hypot(r.x - p.x, r.z - p.z)));
/** The parts of a line in and out of its tunnels. */
const split = ({ points, tunnels }: RailLine) => {
  const hidden = (i: number) =>
    tunnels.some(([a, b]) => (a <= b ? i >= a && i <= b : i >= a || i <= b));
  return { open: points.filter((_, i) => !hidden(i)), hidden: points.filter((_, i) => hidden(i)) };
};
const metro = split(rails.metro);
const lines = {
  steam: railway,
  sTrain: split(rails.sTrain).open,
  lightRail: rails.lightRail.points,
};
const onGround = Object.values(lines).flat();
const toRailway = (p: { x: number; z: number }) =>
  Math.min(...railway.map((r) => Math.hypot(r.x - p.x, r.z - p.z)));

/** In the main hill, or in the arches that stick out of it. */
const inHill = (p: { x: number; z: number }) =>
  ((p.x - HILL.x) / HILL.width) ** 2 + ((p.z - HILL.z) / (HILL.depth + 0.4)) ** 2 < 1.3;
/** In or right at one of the tunnels through the hill in the west. */
const atHill = (p: { x: number; z: number }) => p.x < -29 && Math.abs(p.z - HILL.z) < 7.3;
const TO_CAMERA = new THREE.Vector3(
  Math.cos(AZIMUTH) * Math.cos(ELEVATION),
  Math.sin(ELEVATION),
  Math.sin(AZIMUTH) * Math.cos(ELEVATION),
);

/** Not on the ground of the city: the bridges have tests of their own. */
const ELSEWHERE = ['ground', 'sails', 'zoo bridges', 'race'];
/** Where the railway crosses the S-train. */
/** Where the streets to the construction site and to the farm cross the railway and the S-train. */
const atOverpass = (p: { x: number; z: number }, margin = 0) =>
  (p.z < OVERPASS.railway + 1 && Math.abs(p.x - OVERPASS.x) < 2.2 + margin) ||
  (p.z > FARM_ROAD.railway - 1 && Math.abs(p.x - FARM_ROAD.x) < 2.2 + margin);
const atDiamond = (p: { x: number; z: number }) => near(RACE.diamonds, p) < 6.5;
/** Corners of everything that stands on the ground. */
const scenery = createScenery(network);
const meshes = (scenery.object.children as THREE.Mesh<THREE.BufferGeometry>[]).filter(
  (m) => m.isMesh && m.name !== 'lights',
);
const vertices = meshes
  .filter((m) => !ELSEWHERE.includes(m.name) && !m.name.startsWith('streets'))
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
      expect(near(onGround, p)).toBeGreaterThan(RAILWAY_HALF_WIDTH);
      expect(near(metro.open, p)).toBeGreaterThan(0.6);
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
      const around = vertices.filter((v) => covers(b, v.x, v.z, 0.05));
      expect(Math.max(...around.map((v) => v.y))).toBeGreaterThan(b.height - 0.06);
      // Its walls reach the listed width and depth.
      const box = new THREE.Box2().setFromPoints(around.map((v) => new THREE.Vector2(v.x, v.z)));
      const size = box.getSize(new THREE.Vector2());
      const [w, d] = Math.abs(Math.sin(b.turn)) > 0.5 ? [b.depth, b.width] : [b.width, b.depth];
      expect(size.x).toBeGreaterThan(w - 0.1);
      expect(size.y).toBeGreaterThan(d - 0.1);
      for (const p of spots(b)) {
        expect(surfaceAt(p.x, p.z)).toBe('grass');
        expect(isRiver(p.x, p.z)).toBe(false);
        expect(near(onGround, p)).toBeGreaterThan(RAILWAY_HALF_WIDTH);
        expect(near(metro.open, p)).toBeGreaterThan(0.62);
        expect(siteList.some(([, s]) => covers(s, p.x, p.z))).toBe(false);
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
    railway.forEach((p, i) => {
      const q = railway[(i + 1) % railway.length]!;
      expect(Math.hypot(q.x - p.x, q.z - p.z)).toBeLessThan(0.7);
      if (inHill(p)) {
        // Only the hidden start of the entrance road is near, inside the hill.
        expect(p.x).toBeLessThan(PLAN.tunnelX - 2);
        return;
      }
      if (atOverpass(p, 1)) return;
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

  it('puts no field, tree or anything else on a site, a street or a track', () => {
    // Points all over every triangle, as a field is wide enough to have no corner on a street.
    const wrong: string[] = [];
    const [a, b, c, p] = Array.from({ length: 4 }, () => new THREE.Vector3());
    const tracks = [...Object.values(lines).flat()].filter((q) => !atHill(q));
    const cells = new Set<string>();
    for (const q of tracks)
      for (let i = -3; i <= 3; i++)
        for (let j = -3; j <= 3; j++)
          if (Math.hypot(i, j) * 0.2 < 0.65)
            cells.add(`${Math.round(q.x / 0.2) + i},${Math.round(q.z / 0.2) + j}`);
    for (const mesh of meshes) {
      if (ELSEWHERE.includes(mesh.name) || mesh.name.startsWith('streets')) continue;
      const position = mesh.geometry.getAttribute('position');
      const index = mesh.geometry.getIndex();
      const corners = index?.count ?? position.count;
      const at = (i: number) => index?.getX(i) ?? i;
      for (let i = 0; i < corners; i += 3) {
        a!.fromBufferAttribute(position, at(i));
        b!.fromBufferAttribute(position, at(i + 1));
        c!.fromBufferAttribute(position, at(i + 2));
        const low = Math.min(a!.y, b!.y, c!.y);
        if (low > 1.4 || Math.max(a!.y, b!.y, c!.y) < 0.07) continue;
        const n = Math.ceil(
          Math.max(a!.distanceTo(b!), b!.distanceTo(c!), c!.distanceTo(a!)) / 0.3,
        );
        for (let u = 0; u <= n; u++)
          for (let v = 0; v <= n - u; v++) {
            p!
              .set(0, 0, 0)
              .addScaledVector(a!, u / n)
              .addScaledVector(b!, v / n);
            p!.addScaledVector(c!, (n - u - v) / n);
            if (p!.y < 0.07 || p!.y > 1.4 || atHill(p!)) continue;
            const where =
              surfaceAt(p!.x, p!.z) === 'road'
                ? 'street'
                : cells.has(`${Math.round(p!.x / 0.2)},${Math.round(p!.z / 0.2)}`)
                  ? 'track'
                  : siteList.find(([, s]) => covers(s, p!.x, p!.z, -0.05))?.[0];
            if (where) wrong.push(`${where} ${p!.toArray().map((q) => q.toFixed(2))}`);
          }
      }
    }
    expect(wrong.length, wrong.slice(0, 400).join('\n')).toBe(0);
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

  it.each(Object.entries(rails))('has a smooth %s line', (id, { points, stations }) => {
    const n = points.length;
    const least = { sTrain: 5, metro: 4.5, lightRail: 2.5 }[id]!;
    const open = new Set(split(rails[id as keyof typeof rails]).open);
    points.forEach((p, i) => {
      const at = (k: number) => points[(i + k) % n]!;
      const step = Math.hypot(at(1).x - p.x, at(1).z - p.z);
      expect(step).toBeGreaterThan(0.45);
      expect(step).toBeLessThan(0.55);
      if (!open.has(p) || !open.has(at(4))) return;
      expect(Math.abs(at(1).y - p.y) / step).toBeLessThan(id === 'metro' ? 0.16 : 0.05);
      // Slopes begin and end gently.
      expect(Math.abs(at(2).y - 2 * at(1).y + p.y) / step).toBeLessThan(0.035);
      const u = Math.atan2(at(2).z - p.z, at(2).x - p.x);
      const v = Math.atan2(at(4).z - at(2).z, at(4).x - at(2).x);
      const turn = Math.abs(Math.atan2(Math.sin(v - u), Math.cos(v - u)));
      if (turn > 0.02)
        expect(Math.hypot(at(4).x - at(2).x, at(4).z - at(2).z) / turn).toBeGreaterThan(least);
    });
    expect(stations.length).toBeGreaterThanOrEqual(3);
    // Straight and level along the platforms.
    const half = { sTrain: 13, metro: 6, lightRail: 5 }[id]!;
    for (const s of stations)
      for (let k = -half; k <= half; k++) {
        const p = points[(s + k + n) % n]!;
        const q = points[s]!;
        expect(Math.min(Math.abs(p.x - q.x), Math.abs(p.z - q.z))).toBeLessThan(0.05);
        expect(Math.abs(p.y - q.y)).toBeLessThan(0.02);
      }
  });

  it('keeps all lines apart, and clear of streets and water', () => {
    const list = Object.entries(lines);
    list.forEach(([, a], i) => {
      for (const [, b] of list.slice(i + 1))
        for (const p of a) if (!atDiamond(p)) expect(near(b, p)).toBeGreaterThan(1.7);
    });
    for (const p of [...lines.sTrain, ...lines.steam])
      if (!inHill(p) && !isOnBridge(p.x, p.z, 0.3) && !atOverpass(p))
        expect(surfaceAt(p.x, p.z)).toBe('grass');
    for (const p of lines.lightRail) {
      const street = crossings.some((c) => Math.hypot(c.x - p.x, c.z - p.z) < 2.7);
      if (!street)
        for (const d of [-0.55, 0, 0.55]) {
          expect(surfaceAt(p.x + d, p.z), `${p.x}, ${p.z}`).toBe('grass');
          expect(surfaceAt(p.x, p.z + d), `${p.x}, ${p.z}`).toBe('grass');
        }
    }
    for (const p of metro.open) {
      const under = [...onGround].filter((q) => Math.hypot(q.x - p.x, q.z - p.z) < 1.5);
      for (const q of under) expect(p.y - 0.42 - q.y).toBeGreaterThan(2.4);
      if (surfaceAt(p.x, p.z) !== 'grass') expect(p.y - 0.42).toBeGreaterThan(2.4);
    }
  });

  it('leaves room for every train', () => {
    const mouths = Object.values(METRO_PORTALS);
    // As wide as trains sweep in bends, above the rails and the edge of the deck.
    const boxes: [string, readonly { x: number; y: number; z: number }[], number, number][] = [
      ['steam', railway.filter((p) => !atHill(p)), 0.8, 1.6],
      ['sTrain', lines.sTrain.filter((p) => !atHill(p)), 0.8, 1.6],
      ['lightRail', lines.lightRail, 0.76, 2.2],
      [
        'metro',
        metro.open.filter((p) => mouths.every((m) => Math.hypot(m.x - p.x, m.z - p.z) > 1.3)),
        0.52,
        1.35,
      ],
    ];
    for (const [name, line, half, height] of boxes) {
      const close = vertices.filter((v) =>
        line.some(
          (p) => v.y > p.y + 0.14 && v.y < p.y + height && Math.hypot(p.x - v.x, p.z - v.z) < half,
        ),
      );
      expect(close.slice(0, 3), name).toEqual([]);
    }
    const resting = railYard.sidings.map(({ points, from, to }) =>
      points.slice(Math.ceil(from * 2), Math.floor(to * 2)),
    );
    for (const track of resting) {
      expect(track.length).toBeGreaterThan(40);
      for (const p of track) {
        if (Math.abs(p.x - sites.railYard.x) > sites.railYard.width / 2) continue;
        expect(covers(sites.railYard, p.x, p.z)).toBe(true);
        expect(covers(sites.railYard, p.x, p.z + 0.8)).toBe(true);
        expect(covers(sites.railYard, p.x, p.z - 0.8)).toBe(true);
      }
    }
    resting.slice(1).forEach((t, i) => {
      expect(Math.abs(t[0]!.z - resting[i]![0]!.z)).toBeGreaterThan(1.65);
    });
  });

  it('keeps walkers off the tracks', () => {
    const low = metro.open.filter((p) => p.y < 1.8);
    for (const { points } of walkways)
      points.forEach((a, i) => {
        const b = points[(i + 1) % points.length]!;
        const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.4);
        for (let k = 0; k < n; k++) {
          const p = { x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n };
          expect(near([...onGround, ...low], p), `${p.x}, ${p.z}`).toBeGreaterThan(1.05);
        }
      });
  });

  it('stands the viaduct beside the streets, and high enough above them', () => {
    expect(PILLARS.length).toBeGreaterThan(12);
    for (const p of PILLARS) {
      for (let a = 0; a < 6; a++)
        expect(surfaceAt(p.x + Math.cos(a) * 0.3, p.z + Math.sin(a) * 0.3)).toBe('grass');
      expect(near(onGround, p)).toBeGreaterThan(1.1);
    }
    const low = vertices.filter((v) => v.y > 0.3 && v.y < 2.4 && surfaceAt(v.x, v.z) === 'road');
    const inTunnel = (v: { x: number; z: number }) => v.x < PLAN.tunnelX + 1;
    const island = (v: { x: number; z: number }) => Math.hypot(v.x - 14, v.z - 5.3) < 2;
    expect(low.filter((v) => !inTunnel(v) && !island(v)).slice(0, 3)).toEqual([]);
  });

  it('crosses streets squarely, with room for a car before and a tram in between', () => {
    expect(crossings.length).toBeGreaterThanOrEqual(4);
    const { points } = rails.lightRail;
    crossings.forEach((c, i) => {
      expect(c.id).toBe(i);
      const p = points[c.index]!;
      const q = points[c.index + 2]!;
      expect(Math.hypot(p.x - c.x, p.z - c.z)).toBeLessThan(0.3);
      expect(
        Math.abs((q.x - p.x) * Math.sin(c.turn) + (q.z - p.z) * Math.cos(c.turn)),
      ).toBeLessThan(0.05);
      const lanes = network.lanes.filter((l) => l.crossing === c.id);
      expect(lanes).toHaveLength(2);
      for (const lane of lanes) {
        const middle = lane.path.pointAt(lane.path.length / 2);
        expect(Math.hypot(middle.x - c.x, middle.z - c.z)).toBeLessThan(0.8);
      }
      for (const o of crossings)
        if (o !== c) {
          const apart = Math.abs(o.index - c.index);
          const along = Math.min(apart, points.length - apart) * 0.5;
          expect(along - o.roadWidth - 2 * 0.95).toBeGreaterThan(7.4);
        }
    });
  });

  it('really hides trains in tunnels', () => {
    const solid = meshes.map(
      (m) => new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })),
    );
    const ray = new THREE.Raycaster();
    for (const id of ['metro', 'sTrain'] as const) {
      const { points, tunnels } = rails[id];
      const n = points.length;
      const [a, b] = tunnels[0]!;
      const length = (b - a + n) % n;
      const wide = id === 'metro' ? 0.42 : 0.5;
      const high = id === 'metro' ? 1.25 : 1.45;
      // Right behind the mouth one looks into the tunnel a little.
      for (let k = 2; k <= length - 2; k += 1) {
        const p = points[(a + k) % n]!;
        const q = points[(a + k + 1) % n]!;
        const d = Math.hypot(q.x - p.x, q.z - p.z);
        for (const side of [-wide, 0, wide]) {
          const from = new THREE.Vector3(
            p.x - ((q.z - p.z) / d) * side,
            p.y + high,
            p.z + ((q.x - p.x) / d) * side,
          );
          ray.set(from, TO_CAMERA);
          expect(ray.intersectObjects(solid).length, `${id} ${from.toArray()}`).toBeGreaterThan(0);
        }
      }
    }
  });

  it('has butterfly perches all over, in plain view', () => {
    expect(perches.length).toBeGreaterThanOrEqual(80);
    const solid = meshes.map(
      (m) => new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })),
    );
    const ray = new THREE.Raycaster();
    const right = new THREE.Vector3(1, 0, -1).normalize();
    const up = TO_CAMERA.clone().cross(right).normalize();
    const cells = new Set<string>();
    for (const p of perches) {
      cells.add(
        `${Math.floor((p.x - bounds.minX) / ((bounds.maxX - bounds.minX) / 4))} ${Math.floor((p.z - bounds.minZ) / 25.4)}`,
      );
      expect(siteList.some(([, s]) => covers(s, p.x, p.z, 0.4))).toBe(false);
      expect(near([...onGround, ...metro.open], p)).toBeGreaterThan(1.2);
      expect(surfaceAt(p.x, p.z)).not.toBe('road');
      for (const [u, v] of [
        [0, 0],
        [0.3, 0],
        [-0.3, 0],
        [0, 0.3],
      ] as const) {
        const from = new THREE.Vector3(p.x, p.y + 0.22, p.z)
          .addScaledVector(right, u)
          .addScaledVector(up, v);
        ray.set(from, TO_CAMERA);
        expect(ray.intersectObjects(solid), JSON.stringify(p)).toHaveLength(0);
      }
    }
    // All of the city, and the island in the sea.
    expect(cells.size).toBe(13);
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
    expect(meshes.length).toBeLessThanOrEqual(28);
    // More than half of it is usually out of view.
    expect(triangles).toBeLessThan(245_000);
    for (const mesh of meshes) {
      mesh.geometry.computeBoundingBox();
      expect(mesh.geometry.boundingSphere!.radius).toBeGreaterThan(1);
      const values = mesh.geometry.getAttribute('position').array as Float32Array;
      expect(values.every(Number.isFinite)).toBe(true);
    }
  });
});
