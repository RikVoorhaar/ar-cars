import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Vector3Tuple } from 'three';
import { hopPose } from '../src/client/vehicle/createVehicle.ts';
import {
  axleGeometry,
  bodyGeometry,
  eyeGeometry,
  lampGeometry,
  rodGeometry,
  vehicleFrame,
} from '../src/client/vehicle/geometry.ts';
import {
  ARCH_GAP,
  arcLengths,
  bodyOutline,
  bounds,
  endWindow,
  flattenPath,
  insetSteps,
  outlineDistance,
  outlineNormals,
  pointInPolygon,
  signedArea,
} from '../src/shared/outline.ts';
import { crayonColor, shellColors, tintPaper } from '../src/client/vehicle/shellColors.ts';
import { DRAWING } from '../src/shared/page.ts';
import { STARTERS, TOWN_BUSES } from '../src/shared/starters.ts';
import { COUPLING_HEIGHT } from '../src/shared/vehicles/railParts.ts';
import { VEHICLES, VEHICLE_TYPES } from '../src/shared/vehicles/index.ts';

describe('flattenPath', () => {
  it('handles relative, shorthand and implicit commands', () => {
    const [square] = flattenPath('m10 10 h10 v10 h-10z', 100);
    expect(square).toEqual([
      { x: 10, y: 10 },
      { x: 20, y: 10 },
      { x: 20, y: 20 },
      { x: 10, y: 20 },
    ]);
    expect(flattenPath('M0 0 5 0 5-5', 100)[0]).toEqual([
      { x: 0, y: 0 },
      { x: 5, y: 0 },
      { x: 5, y: -5 },
    ]);
  });
  it('follows arcs and curves', () => {
    const circle = flattenPath('M-10 0 A10 10 0 1 0 10 0 A10 10 0 1 0 -10 0 Z', 0.5)[0]!;
    for (const p of circle) expect(Math.hypot(p.x, p.y)).toBeCloseTo(10, 5);
    expect(Math.abs(signedArea(circle))).toBeCloseTo(Math.PI * 100, 0);
    const curve = flattenPath('M0 0 C0 10 10 10 10 0', 0.5)[0]!;
    expect(Math.max(...curve.map((p) => p.y))).toBeCloseTo(7.5, 1);
  });
  it('rejects nonsense', () => {
    expect(() => flattenPath('10 10')).toThrow();
    expect(() => flattenPath('M10')).toThrow();
  });
});

describe.each(VEHICLES.map((def) => [def.id, def] as const))('%s', (_, def) => {
  const outline = bodyOutline(def, 2);
  const normals = outlineNormals(outline);
  const silhouette = { outline, normals, arcs: arcLengths(outline) };
  const frame = vehicleFrame(def, outline);

  it('stays inside the drawing area, printed line included', () => {
    const margin = 0.6;
    const boxes = [
      bounds(flattenPath(def.body)[0]!),
      ...def.wheels.map((w) => ({
        x: w.x - w.radius,
        y: w.y - w.radius,
        width: 2 * w.radius,
        height: 2 * w.radius,
      })),
    ];
    for (const box of boxes) {
      expect(box.x).toBeGreaterThanOrEqual(margin);
      expect(box.y).toBeGreaterThanOrEqual(margin);
      expect(box.x + box.width).toBeLessThanOrEqual(DRAWING.width - margin);
      expect(box.y + box.height).toBeLessThanOrEqual(DRAWING.height - margin);
    }
  });

  it.runIf(def.arches !== false)('has wheel arches cut out of the body', () => {
    for (const w of def.wheels) {
      expect(pointInPolygon(w, outline)).toBe(false);
      expect(outlineDistance(w, outline)).toBeGreaterThan(w.radius + ARCH_GAP - 0.1);
    }
  });

  it('has outward normals and insets that stay inside', () => {
    insetSteps(outline, normals, 9).forEach((step, i) => {
      const p = outline[i]!;
      expect(
        pointInPolygon({ x: p.x + normals[i]!.x * 0.2, y: p.y + normals[i]!.y * 0.2 }, outline),
      ).toBe(false);
      expect(pointInPolygon({ x: p.x + step.x, y: p.y + step.y }, outline)).toBe(true);
    });
  });

  it('is a cheap mesh of the right size, on the ground', () => {
    const body = bodyGeometry(def, silhouette, frame);
    const axles = def.wheels.map((w) => axleGeometry(def, w, frame.scale));
    const lamps = lampGeometry(def, frame);
    const rod = rodGeometry(def, frame);
    const parts = [
      body,
      ...axles,
      ...(lamps ? [lamps] : []),
      ...(rod ? [rod] : []),
      ...(def.face ? [eyeGeometry(def.face, frame.scale)] : []),
    ];
    expect(parts.length).toBeLessThanOrEqual(5);
    expect(parts.reduce((n, g) => n + g.index!.count / 3, 0)).toBeLessThan(4000);
    for (const g of parts) {
      for (const name of ['position', 'normal', 'uv']) {
        expect([...g.getAttribute(name).array].every(Number.isFinite)).toBe(true);
      }
    }
    body.computeBoundingBox();
    const { min, max } = body.boundingBox!;
    expect(max.x - min.x).toBeLessThanOrEqual(def.worldLength + 1e-6);
    // Boats lie a little below the water.
    expect(min.y).toBeGreaterThanOrEqual(def.boat ? -0.3 : 0);
    if (def.boat) expect(min.y).toBeLessThan(-0.1);
    expect(min.z).toBeCloseTo(-max.z);
    for (const g of parts) {
      g.computeBoundingBox();
      expect(g.boundingBox!.max.z - g.boundingBox!.min.z).toBeLessThanOrEqual(def.boat ? 2 : 1.1);
    }
  });

  it('has props that fit on the page', () => {
    for (const prop of def.props ?? []) {
      const box = bounds(flattenPath(prop.path).flat());
      expect(Math.min(box.x, box.y)).toBeGreaterThanOrEqual(0.6);
      expect(box.x + box.width).toBeLessThanOrEqual(DRAWING.width - 0.6);
    }
  });

  it('is a closed body with its faces pointing outwards', () => {
    const g = bodyGeometry(def, silhouette, frame);
    const position = g.getAttribute('position');
    const normal = g.getAttribute('normal');
    const at = (a: typeof position, i: number): Vector3Tuple => [a.getX(i), a.getY(i), a.getZ(i)];
    let volume = 0;
    let wrong = 0;
    for (let i = 0; i < g.index!.count; i += 3) {
      const ids = [0, 1, 2].map((k) => g.index!.getX(i + k));
      const [a, b, c] = ids.map((id) => at(position, id)) as [
        Vector3Tuple,
        Vector3Tuple,
        Vector3Tuple,
      ];
      const cross = crossProduct(sub(b, a), sub(c, a));
      volume += dot(a, crossProduct(b, c)) / 6;
      const mean = ids
        .map((id) => at(normal, id))
        .reduce((s, n) => [s[0] + n[0], s[1] + n[1], s[2] + n[2]]);
      if (Math.hypot(...cross) > 1e-5 && dot(cross, mean) < 0) wrong += Math.hypot(...cross) / 2;
    }
    expect(volume).toBeGreaterThan(0);
    // Hairline slivers in tight corners are fine.
    // So are those that the narrowing bow opens up, below the water.
    expect(wrong).toBeLessThan(def.boat ? 0.3 : 0.005);
  });
});

it('has one definition per type, with the page index that is printed', () => {
  expect(VEHICLES.map((v) => v.id)).toEqual([...VEHICLE_TYPES]);
  VEHICLES.forEach((v, i) => expect(v.pageIndex).toBe(i));
});

it('keeps the full bevel on corners that are tighter than it', () => {
  const [square] = flattenPath('M0 0 H40 Q43 0 43 3 V40 H0 Z', 1);
  const steps = insetSteps(square!, outlineNormals(square!), 9);
  square!.forEach((p, i) => {
    expect(steps[i]!.room).toBeGreaterThan(0.97);
    expect(outlineDistance({ x: p.x + steps[i]!.x, y: p.y + steps[i]!.y }, square!)).toBeCloseTo(
      9,
      0,
    );
  });
});

describe('sparse coloring', () => {
  const page = (color: (x: number, y: number) => number[]) => {
    const data = new Uint8ClampedArray(230 * 115 * 4);
    for (let i = 0; i < 230 * 115; i++)
      data.set([...color(i % 230, Math.floor(i / 230)), 255], i * 4);
    return { width: 230, height: 115, data };
  };
  it('finds the main crayon color, or none', () => {
    const patch = page((x, y) =>
      x < 40 && y < 20 ? [250, 160, 60] : x > 220 && y < 9 ? [40, 80, 220] : [250, 250, 250],
    );
    expect(crayonColor(patch, null, 0.004)!.map(Math.round)).toEqual([250, 160, 60]);
    expect(
      crayonColor(
        page(() => [246, 248, 250]),
        null,
        0.004,
      ),
    ).toBeNull();
  });
  it('tints paper but leaves crayon alone', () => {
    const [paper, crayon] = tintPaper(
      [
        [255, 255, 255],
        [220, 40, 40],
      ],
      [250, 160, 60],
    );
    expect(paper![2]).toBeLessThan(180);
    expect(crayon).toEqual([220, 40, 40]);
  });
});

describe('shellColors', () => {
  const def = VEHICLES[0]!;
  const outline = bodyOutline(def, 2);
  const normals = outlineNormals(outline);
  const arcs = arcLengths(outline);
  const paint = (color: (x: number, y: number) => number[]) => {
    const [width, height] = [460, 230];
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) data.set([...color(x / 2, y / 2), 255], (y * width + x) * 4);
    }
    return shellColors({ width, height, data }, outline, normals, arcs, []);
  };

  it('ignores thin black lines', () => {
    for (const c of paint((x) => (x % 12 < 1.5 ? [0, 0, 0] : [240, 60, 40]))) {
      expect(c[0]).toBeCloseTo(240, 0);
      expect(c[1]).toBeCloseTo(60, 0);
    }
  });
  it('keeps a body that was really colored black', () => {
    for (const c of paint(() => [20, 20, 25])) expect(c[0]).toBeCloseTo(20, 0);
  });
  it('changes smoothly over stripes and follows position', () => {
    const colors = paint((x) => (x > 115 ? [230, 40, 40] : [40, 40, 230]));
    const front = outline.findIndex((p) => p.x === Math.max(...outline.map((q) => q.x)));
    expect(colors[front]![0]).toBeGreaterThan(220);
    colors.forEach((c, i) => {
      const next = colors[(i + 1) % colors.length]!;
      expect(Math.abs(c[0] - next[0])).toBeLessThan(40);
    });
  });
});

it('puts a windshield in front and a rear window at the back of the car', () => {
  const def = VEHICLES[0]!;
  const outline = bodyOutline(def, 2);
  const normals = outlineNormals(outline);
  const windows = def.windows.map((d) => flattenPath(d)[0]!);
  const front = endWindow(outline, normals, windows, 1)!;
  const back = endWindow(outline, normals, windows, -1)!;
  expect(outline[front.from]!.x).toBeGreaterThan(130);
  expect(outline[back.to]!.x).toBeLessThan(90);
});

it('hops from and back to rest', () => {
  expect(hopPose(0)).toEqual({ height: 0, stretch: 1 });
  expect(hopPose(1)).toEqual({ height: 0, stretch: 1 });
  expect(hopPose(0.4).height).toBeCloseTo(1);
  for (let t = 0; t <= 1; t += 0.01)
    expect(Math.abs(hopPose(t).stretch - hopPose(t + 0.01).stretch)).toBeLessThan(0.08);
});

const sub = (a: Vector3Tuple, b: Vector3Tuple): Vector3Tuple => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];
const dot = (a: Vector3Tuple, b: Vector3Tuple) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const crossProduct = (a: Vector3Tuple, b: Vector3Tuple): Vector3Tuple => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

describe.each(VEHICLES.filter((v) => v.rail).map((def) => [def.id, def] as const))(
  '%s on rails',
  (_, def) => {
    const outline = bodyOutline(def, 2);
    const frame = vehicleFrame(def, outline);
    const silhouette = {
      outline,
      normals: outlineNormals(outline),
      arcs: arcLengths(outline),
    };
    const body = bodyGeometry(def, silhouette, frame);
    const axles = def.wheels.map((w) => axleGeometry(def, w, frame.scale));
    const rod = rodGeometry(def, frame);
    body.computeBoundingBox();
    const box = body.boundingBox!;

    it('is small enough for the tracks and centred on its length', () => {
      const parts = [body, ...axles, ...(rod ? [rod] : [])];
      expect(parts.length).toBeLessThanOrEqual(4);
      expect(parts.reduce((n, g) => n + g.index!.count / 3, 0)).toBeLessThanOrEqual(3500);
      for (const g of parts) {
        g.computeBoundingBox();
        expect(g.boundingBox!.max.z - g.boundingBox!.min.z).toBeLessThanOrEqual(1);
      }
      expect(box.max.y).toBeLessThanOrEqual(def.id === 'tram' ? 1.7 : 1.4);
      expect(box.max.x).toBeCloseTo(def.worldLength / 2, 2);
      expect(box.min.x).toBeCloseTo(-def.worldLength / 2, 2);
    });

    it('stands on its wheels, with nothing below them', () => {
      def.wheels.forEach((w) =>
        expect((frame.groundY - w.y - w.radius) * frame.scale).toBeCloseTo(0),
      );
      const rodDrop = def.props?.find((p) => p.crank);
      const low = rodDrop ? bounds(flattenPath(rodDrop.path)[0]!) : null;
      if (low) expect(low.y + low.height + rodDrop!.crank!).toBeLessThan(frame.groundY);
      expect(box.min.y).toBeGreaterThan(0.02);
    });

    it.runIf(def.rail!.role !== 'unit')('is coupled at the common height', () => {
      const middles = (def.props ?? [])
        .filter((p) => p.shape === 'barrel' && flattenPath(p.path).length === 2)
        .map((p) => bounds(flattenPath(p.path)[0]!));
      expect(middles).toHaveLength(1);
      const y = middles[0]!.y + middles[0]!.height / 2;
      expect((frame.groundY - y) * frame.scale).toBeCloseTo(COUPLING_HEIGHT, 2);
    });
  },
);

describe('town buses', () => {
  it('are two city buses with their own ids and a drawing that exists', () => {
    expect(TOWN_BUSES.map((b) => b.id)).toEqual(['town-bus-1', 'town-bus-2']);
    for (const bus of TOWN_BUSES) {
      expect(bus.vehicleType).toBe('citybus');
      expect(existsSync(`public${bus.drawingUrl}`)).toBe(true);
      expect(STARTERS.some((s) => s.id === bus.id)).toBe(false);
    }
  });
});
