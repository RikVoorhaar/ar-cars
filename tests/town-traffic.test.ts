import { describe, expect, it } from 'vitest';
import {
  carPose,
  createNetwork,
  MAX_CAR_LENGTH,
  MAX_CAR_WIDTH,
  overlapDepth,
  type Pose,
} from '../src/client/town/network.ts';
import { LAYOUT } from '../src/client/town/layout.ts';
import { Traffic } from '../src/client/town/traffic.ts';

const network = createNetwork();
const MIXED = [3.6, 2.6, 2, 2.2, 3, 2, 2.4, 3.4, 2, 2.8];
const lengths = (n: number) => Array.from({ length: n }, (_, i) => MIXED[i % MIXED.length]!);

describe('network', () => {
  it('joins lanes without gaps or kinks', () => {
    for (const lane of network.lanes) {
      expect(lane.next.length).toBeGreaterThan(0);
      for (const id of lane.next) {
        const a = lane.path.end;
        const b = network.lanes[id]!.path.start;
        expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(1e-6);
        expect(a.tx * b.tx + a.tz * b.tz).toBeGreaterThan(0.9999);
      }
    }
  });

  it('has room behind every junction for the longest vehicle', () => {
    for (const lane of network.lanes) {
      if (lane.kind !== 'turn') expect(lane.path.length).toBeGreaterThan(MAX_CAR_LENGTH + 0.95);
    }
  });

  it('reaches every road from every road', () => {
    // The inner lane of the circuit is for race cars, which never leave it.
    const all = network.lanes.filter((l) => l.race !== 'inner');
    const roads = all.filter((l) => l.kind === 'road').length;
    for (const start of all) {
      const seen = new Set<number>();
      const queue = [...start.next];
      while (queue.length) {
        const id = queue.pop()!;
        if (seen.has(id)) continue;
        seen.add(id);
        queue.push(...network.lanes[id]!.next);
      }
      expect([...seen].filter((id) => network.lanes[id]!.kind === 'road')).toHaveLength(roads);
    }
  });

  it('keeps cars at the stop line clear of all turns', () => {
    for (const { turns } of network.junctions) {
      const incoming = network.lanes.filter((l) => l.next.some((id) => turns.includes(id)));
      for (const lane of incoming) {
        const waiting = carPose(3.5, (d) => lane.path.pointAt(lane.path.length - 0.45 - d));
        for (const id of turns) {
          if (lane.next.includes(id)) continue;
          const turn = network.lanes[id]!;
          const from = incoming.find((l) => l.next.includes(id))!;
          const to = network.lanes[turn.next[0]!]!;
          for (let s = 0; s < turn.path.length + 3.5; s += 0.1) {
            const pose = carPose(3.5, (d) => {
              const at = s - d;
              if (at < 0) return from.path.pointAt(from.path.length + at);
              return at > turn.path.length
                ? to.path.pointAt(at - turn.path.length)
                : turn.path.pointAt(at);
            });
            expect(
              overlapDepth(waiting, 3.5, MAX_CAR_WIDTH, pose, 3.5, MAX_CAR_WIDTH),
            ).toBeLessThan(0.02);
          }
        }
      }
    }
  });
});

describe('traffic', () => {
  it.each([
    [25, 1],
    [25, 2],
    [25, 3],
    [40, 1],
    [40, 2],
    [40, 3],
    // All that may drive at once, and the town's own buses.
    [52, 1],
    [52, 2],
    [52, 3],
  ])(
    'runs %i mixed cars for 30 minutes (seed %i)',
    (count, seed) => {
      const traffic = new Traffic(network, seed);
      const cars = lengths(count).map((length, i) => ({ id: `car${i}`, length }));
      for (const c of cars) traffic.add(c.id, c.length);

      let worst = 0;
      let longestStop = 0;
      let sharpestTurn = 0;
      let leastPerMinute = Infinity;
      const stopped = new Map<string, number>();
      const lastHeading = new Map<string, { hx: number; hz: number }>();
      const visited = new Map<string, Set<number>>(cars.map((c) => [c.id, new Set()]));
      const atWindow = new Map<string, number>();
      // Trams come by all the time, and a little out of step at every crossing.
      const streets = [...LAYOUT.crossings, ...LAYOUT.overpasses];
      const gates = streets.map(({ id }) => ({
        id,
        closed: false,
        left: 4 + id * 5,
        since: 0,
      }));
      let trams = 0;
      let latestOnCrossing = 0;
      const nearCrossing = (pose: Pose, length: number, id: number) => {
        const { x, z, turn, roadWidth, half } = streets[id]!;
        const track = { x, z, hx: Math.cos(turn), hz: -Math.sin(turn) };
        return overlapDepth(pose, length, MAX_CAR_WIDTH, track, roadWidth, 2 * half - 0.6) > 0;
      };
      const dt = 1 / 30;
      const window = 180 / dt;
      for (let i = 1; i <= 1800 / dt; i++) {
        for (const gate of gates) {
          gate.left -= dt;
          gate.since += dt;
          if (gate.left > 0) continue;
          gate.closed = !gate.closed;
          gate.since = 0;
          gate.left = gate.closed ? 6 + ((trams++ * 7) % 5) : 9 + ((trams * 11) % 14);
          traffic.setCrossingClosed(gate.id, gate.closed);
        }
        // A child that taps cars all the time.
        if (seed === 2 && i % 20 === 0) traffic.boost(`car${(i * 7) % count}`);
        traffic.step(dt);
        const poses = cars.flatMap((c) => {
          const pose = traffic.pose(c.id);
          return pose ? [{ ...c, pose }] : [];
        });
        for (const c of poses) {
          const state = traffic.get(c.id)!;
          visited.get(c.id)!.add(state.lane.id);
          const stop = state.speed < 0.01 ? (stopped.get(c.id) ?? 0) + dt : 0;
          stopped.set(c.id, stop);
          longestStop = Math.max(longestStop, stop);
          const last = lastHeading.get(c.id);
          if (last)
            sharpestTurn = Math.max(
              sharpestTurn,
              // Everything goes faster on the circuit.
              Math.abs(last.hx * c.pose.hz - last.hz * c.pose.hx) /
                (state.lane.pace?.(state.s) ?? 1),
            );
          lastHeading.set(c.id, c.pose);
          if (i % window === 0) {
            leastPerMinute = Math.min(
              leastPerMinute,
              (state.travelled - (atWindow.get(c.id) ?? 0)) / 3,
            );
            atWindow.set(c.id, state.travelled);
          }
        }
        for (const { id, closed, since } of gates) {
          if (!closed || !poses.some((c) => nearCrossing(c.pose, c.length, id))) continue;
          latestOnCrossing = Math.max(latestOnCrossing, since);
          expect(traffic.isCrossingOccupied(id)).toBe(true);
        }
        if (i % 6 === 0) {
          for (let a = 0; a < poses.length; a++)
            for (let b = a + 1; b < poses.length; b++) {
              const p = poses[a]!;
              const q = poses[b]!;
              worst = Math.max(
                worst,
                overlapDepth(p.pose, p.length, MAX_CAR_WIDTH, q.pose, q.length, MAX_CAR_WIDTH),
              );
            }
        }
      }
      // Which parts of the city everybody has seen.
      const area = (id: number) => {
        const { x, z } = network.lanes[id]!.path.pointAt(network.lanes[id]!.path.length / 2);
        if (z < -16.5) return 'harbor';
        return `${x < -12.5 ? 'west' : x < 0 ? 'middle' : x < 26.5 ? 'east' : 'new'} ${z < 5 ? 'back' : 'front'}`;
      };
      const total = cars.reduce((sum, c) => sum + (traffic.get(c.id)?.travelled ?? 0), 0);
      console.log(
        `${count} cars, seed ${seed}: overlap ${worst.toFixed(4)}, longest stop ${longestStop.toFixed(1)} s, ` +
          `slowest car ${leastPerMinute.toFixed(1)} units/min in any 3 min, average speed ${(total / count / 1800).toFixed(2)}, ` +
          `sharpest turn ${((sharpestTurn * 180) / Math.PI).toFixed(1)} deg/frame, ` +
          `on a crossing up to ${latestOnCrossing.toFixed(1)} s after it closed`,
      );
      expect([...traffic.driving]).toHaveLength(count);
      expect(worst).toBeLessThan(0.02);
      expect(longestStop).toBeLessThan(45);
      expect(leastPerMinute).toBeGreaterThan(40);
      expect(total / count / 1800).toBeGreaterThan(count > 25 ? 1.6 : 2);
      expect(sharpestTurn).toBeLessThan(seed === 2 ? 0.16 : 0.12);
      for (const lanes of visited.values()) {
        expect(lanes.size).toBeGreaterThan(network.lanes.length / 2);
        expect(new Set([...lanes].map(area)).size).toBe(9);
      }
      expect(latestOnCrossing).toBeGreaterThan(0.5);
      // The way to the farm is the longest: across a junction and two lines.
      expect(latestOnCrossing).toBeLessThan(9);
    },
    120_000,
  );

  it('lets a car in from the tunnel when the town is busy', () => {
    const traffic = new Traffic(network, 7);
    lengths(40).forEach((length, i) => traffic.add(`car${i}`, length));
    for (let i = 0; i < 600; i++) traffic.step(1 / 30);
    traffic.add('new', 3.6, { entrance: true });
    traffic.add('new2', 2, { entrance: true });
    expect(traffic.get('new')?.lane.kind).toBe('entrance');
    expect(traffic.get('new2')).toBeUndefined();
    let seconds = 0;
    while (seconds < 120 && traffic.get('new2')?.lane.kind !== 'road') {
      traffic.step(1 / 30);
      seconds += 1 / 30;
    }
    console.log(`both cars in town after ${seconds.toFixed(1)} s`);
    expect(seconds).toBeLessThan(60);
  });

  it('is repeatable for a seed, and ignores long pauses', () => {
    const run = () => {
      const t = new Traffic(network, 5);
      lengths(6).forEach((length, i) => t.add(`car${i}`, length));
      for (let i = 0; i < 1000; i++) t.step(1 / 60);
      return t;
    };
    const a = run();
    const b = run();
    expect(a.pose('car3')).toEqual(b.pose('car3'));
    const before = a.get('car3')!.travelled;
    a.step(3600);
    expect(a.get('car3')!.travelled - before).toBeLessThan(0.5);
  });

  it('goes twice as fast during a celebration, and not a moment longer', () => {
    const distance = (rush: boolean, steps: number) => {
      const t = new Traffic(network, 5);
      t.add('car', 2);
      for (let i = 0; i < 60; i++) t.step(1 / 60);
      if (rush) t.rush(10);
      for (let i = 0; i < steps; i++) t.step(1 / 60);
      return t.get('car')!.travelled;
    };
    // Alone in town, 10 s of rushing get it as far as almost 20 s of ordinary driving.
    expect(distance(true, 600)).toBeGreaterThan(distance(false, 1150));
    expect(distance(true, 600)).toBeLessThan(distance(false, 1200));
    expect(distance(true, 1200)).toBeLessThan(distance(false, 1800));
  });

  it('forgets removed cars and gives their place away', () => {
    const traffic = new Traffic(network, 1);
    lengths(300).forEach((length, i) => traffic.add(`car${i}`, length));
    const driving = [...traffic.driving].length;
    expect(driving).toBeLessThan(300);
    for (let i = 0; i < 300; i += 2) traffic.remove(`car${i}`);
    for (let i = 0; i < 3000; i++) traffic.step(1 / 30);
    expect(traffic.get('car0')).toBeUndefined();
    expect(traffic.get('car1')).toBeDefined();
    traffic.remove('unknown');
  });
});
