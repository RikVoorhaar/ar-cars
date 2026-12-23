import { describe, expect, it } from 'vitest';
import { LAYOUT } from '../src/client/town/layout.ts';
import { Moorings, type Boat } from '../src/client/town/life/moorings.ts';
import { newSpot } from '../src/client/town/life/track.ts';
import { isSea } from '../src/client/town/plan.ts';
import { createRandom } from '../src/client/town/random.ts';

const FRAME = 1 / 60;
const LENGTHS = [3.3, 4.3, 4.7, 3.5, 5, 3.7, 3.3, 4.3, 5, 4.7];

function setup(count: number) {
  const moorings = new Moorings(LAYOUT.port);
  const boats = LENGTHS.slice(0, count).map((length, i) => {
    const boat = moorings.add(length);
    expect(i < 2 ? moorings.launch(boat) : moorings.moor(boat) || moorings.launch(boat)).toBe(true);
    return boat;
  });
  return { moorings, boats };
}

/** Places along the middle of a boat. */
const middles = (boat: Boat) => {
  const spot = newSpot();
  return [0.1, 0.35, 0.65, 0.9].map((t) => ({
    ...boat.sample(boat.nose - boat.length * t, spot),
  }));
};

describe('the port', () => {
  it('has all its water in the sea', () => {
    const { lane, berths } = LAYOUT.port;
    expect(berths).toHaveLength(6);
    for (const p of [...lane, ...berths.flat()])
      expect(isSea(p.x, p.z), `${p.x} ${p.z}`).toBe(true);
    for (const p of lane) expect(isSea(p.x - 1.2, p.z) && isSea(p.x, p.z - 1.2)).toBe(true);
  });

  it.each([6, 10])(
    'swaps %i boats without jumps or collisions',
    (count) => {
      const { moorings, boats } = setup(count);
      const random = createRandom(count);
      const before = boats.map((b) => ({ ...b.sample(b.nose, newSpot()) }));
      const spot = newSpot();
      const moored = new Set<Boat>();
      const close: unknown[] = [];
      let sent = 0;
      for (let i = 0; i < 60 * 1500; i++) {
        const calm = i % 30000 > 9000;
        if (!calm && random() < 0.004)
          if (moorings.tap(boats[Math.floor(random() * count)]!)) sent++;
        moorings.update(FRAME);
        boats.forEach((boat, k) => {
          boat.sample(boat.nose, spot);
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
    },
    60_000,
  );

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
    expect(moorings.lane.trains.length).toBe(boats.filter((b) => b.train).length);
    expect(boats.every((b) => Number.isFinite(b.nose))).toBe(true);
  });
});
