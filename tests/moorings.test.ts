import { describe, expect, it } from 'vitest';
import { LAYOUT } from '../src/client/town/layout.ts';
import { Moorings, type Boat } from '../src/client/town/life/moorings.ts';
import { isSea } from '../src/client/town/plan.ts';
import { createRandom } from '../src/client/town/random.ts';

const FRAME = 1 / 60;
const LENGTHS = [3.3, 4.3, 4.7, 3.5, 5, 3.7, 3.3, 4.3, 5, 4.7];

function setup(count: number) {
  const moorings = new Moorings(LAYOUT.port, createRandom(count + 40));
  const boats = LENGTHS.slice(0, count).map((length, i) => {
    const boat = moorings.add(length);
    expect(i < 2 ? moorings.launch(boat) : moorings.moor(boat) || moorings.launch(boat)).toBe(true);
    return boat;
  });
  return { moorings, boats };
}

/** Places along the middle of a boat. */
const middles = (boat: Boat) =>
  [-0.4, -0.15, 0.15, 0.4].map((t) => ({
    x: boat.x + Math.cos(boat.heading) * boat.length * t,
    z: boat.z + Math.sin(boat.heading) * boat.length * t,
  }));

describe('the port', () => {
  it('has all its water in the sea', () => {
    const { roam, berths, gate } = LAYOUT.port;
    expect(berths).toHaveLength(6);
    for (const { x, z } of berths) expect(isSea(x, z) && isSea(gate, z)).toBe(true);
    for (const x of [roam.minX - 2, roam.maxX])
      for (const z of [roam.minZ - 2, 0, roam.maxZ]) expect(isSea(x, z)).toBe(true);
  });

  it.each([6, 10])(
    'swaps %i boats without jumps or collisions',
    (count) => {
      const { moorings, boats } = setup(count);
      const random = createRandom(count);
      const before = boats.map(({ x, z }) => ({ x, z }));
      const moored = new Set<Boat>();
      const close: unknown[] = [];
      const { rocks } = LAYOUT.port;
      const seen = new Set<string>();
      const at: number[] = [];
      let near = 0;
      let sent = 0;
      for (let i = 0; i < 60 * 1500; i++) {
        const calm = i % 30000 > 9000;
        if (!calm && random() < 0.004)
          if (moorings.tap(boats[Math.floor(random() * count)]!)) sent++;
        moorings.update(FRAME);
        boats.forEach((boat, k) => {
          const spot = { x: boat.x, z: boat.z };
          const from = before[k]!;
          if (Math.hypot(spot.x - from.x, spot.z - from.z) > 0.12)
            close.push([
              'jump',
              i,
              k,
              boat.state,
              Math.hypot(spot.x - from.x, spot.z - from.z),
              { ...spot },
              { ...from },
            ]);
          Object.assign(from, spot);
          if (boat.state === 'moored') moored.add(boat);
        });
        if (i % 12) continue;
        const places = boats.map(middles);
        boats.forEach((boat, k) => {
          for (const p of places[k]!) {
            expect(isSea(p.x, p.z)).toBe(true);
            for (const r of rocks)
              if (Math.hypot(p.x - r.x, p.z - r.z) < r.r - 0.5) close.push(['rock', i, k, p]);
          }
          if (boat.state !== 'sailing') return;
          at.push(boat.x);
          if (boat.x < LAYOUT.port.gate - 1) near++;
          seen.add(`${Math.floor(boat.x / 8)} ${Math.floor(boat.z / 8)}`);
        });
        places.forEach((a, k) => {
          for (const b of places.slice(k + 1))
            for (const u of a)
              for (const v of b)
                if (Math.hypot(u.x - v.x, u.z - v.z) < 1.8)
                  close.push([i, k, boats[k]!.state, u, v]);
        });
        if (i % 30000 === 29999 - 11) {
          expect(moorings.due).toBe(0);
          expect(boats.filter((b) => b.state === 'moored').length).toBe(
            count - (count > 6 ? 4 : 2),
          );
        }
      }
      expect(close.slice(0, 3)).toEqual([]);
      expect(sent).toBeGreaterThan(15);
      expect(moored.size).toBe(count);
      // All over the sea, and seldom in front of the moored ones.
      expect(seen.size).toBeGreaterThan(18);
      expect(near / at.length).toBeLessThan(0.05);
    },
    60_000,
  );

  it('never gets stuck, whatever happens', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const random = createRandom(seed);
      const moorings = new Moorings(LAYOUT.port, createRandom(seed + 100));
      const boats = LENGTHS.map((length, i) => {
        const boat = moorings.add(length);
        if (i < 2) moorings.launch(boat);
        else if (!moorings.moor(boat)) moorings.launch(boat);
        return boat;
      });
      for (let i = 0; i < 60 * 420; i++) {
        if (i < 60 * 180 && random() < 0.006) moorings.tap(boats[Math.floor(random() * 10)]!);
        moorings.update(FRAME);
      }
      expect(moorings.due, `seed ${seed}`).toBe(0);
      expect(boats.filter((b) => b.state === 'moored').length, `seed ${seed}`).toBe(6);
    }
  }, 60_000);

  it('goes on after boats are taken away in the middle of anything', () => {
    const { moorings, boats } = setup(8);
    const random = createRandom(4);
    for (let i = 0; i < 60 * 400; i++) {
      if (random() < 0.01) moorings.tap(boats[Math.floor(random() * boats.length)]!);
      if (random() < 0.003) {
        moorings.remove(boats.splice(Math.floor(random() * boats.length), 1)[0]!);
        const boat = moorings.add(4);
        if (!moorings.moor(boat)) moorings.launch(boat);
        boats.push(boat);
      }
      moorings.update(FRAME);
    }
    expect(moorings.boats).toHaveLength(boats.length);
    expect(boats.every((b) => Number.isFinite(b.x + b.z + b.heading))).toBe(true);
  });
});
