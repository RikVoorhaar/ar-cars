import type { Season } from '../../../shared/climate.ts';
import { clamp } from './common.ts';
import type { Crop } from '../farmland.ts';
import type { Tool } from './farmShapes.ts';

/** What grows on the fields at any moment of the year, and which machine works there. No drawing. */

export const ROWS = 8;
export const SEGMENTS = 6;

export interface Job {
  season: Season;
  /** Parts of the season. */
  from: number;
  to: number;
  tool: Tool | 'combine';
  /** What is loaded, for a trailer or a combine. */
  load?: number;
}
const job = (season: Season, from: number, to: number, tool: Job['tool'], load?: number): Job => ({
  season,
  from,
  to,
  tool,
  load,
});

const STRAW = 0xf2cd5c;
const WHEAT = {
  plough: job('spring', 0.02, 0.2, 'plough'),
  sow: job('spring', 0.24, 0.42, 'seeder'),
  cut: job('summer', 0.42, 0.66, 'combine', 0xf0b93a),
  bale: job('summer', 0.72, 0.9, 'baler'),
  fetch: job('autumn', 0.45, 0.62, 'trailer', STRAW),
};
const CORN = {
  plough: job('spring', 0.1, 0.28, 'plough'),
  sow: job('spring', 0.34, 0.5, 'seeder'),
  spray: job('summer', 0.15, 0.32, 'sprayer'),
  cut: job('autumn', 0.12, 0.38, 'combine', 0xffcc2e),
};
const TULIPS = {
  fetch: job('summer', 0.1, 0.3, 'trailer', 0xff6fa0),
  plant: job('autumn', 0.3, 0.5, 'seeder'),
};
const PUMPKINS = {
  plough: job('spring', 0.3, 0.46, 'plough'),
  sow: job('spring', 0.55, 0.72, 'seeder'),
  spray: job('summer', 0.6, 0.8, 'sprayer'),
  dig: job('autumn', 0.45, 0.7, 'harvester'),
};
export const JOBS: Record<Crop, readonly Job[]> = {
  wheat: Object.values(WHEAT),
  corn: Object.values(CORN),
  tulips: Object.values(TULIPS),
  pumpkins: Object.values(PUMPKINS),
};

/** How far a job is, from 0 to 1; `ahead` is what was gained by tapping. */
export const progress = ({ from, to }: Job, age: number, ahead = 0): number =>
  age < from ? 0 : clamp((age - from) / (to - from) + ahead, 0, 1);

/** The job that is being done or that comes next in this season. */
export const jobAt = (crop: Crop, season: Season, age: number): Job | null =>
  JOBS[crop].find((j) => j.season === season && age < j.to) ?? null;

export type SoilLook = 'bare' | 'ploughed' | 'sown' | 'stubble';
/** One piece of a row. Everything is a share of its full size. */
export interface Cell {
  soil: SoilLook;
  plant: number;
  /** From green to gold. */
  ripe: number;
  /** What lies on the ground, or between the leaves. */
  fruit: number;
  stubble: number;
  bale: boolean;
}
export const newCell = (): Cell => ({
  soil: 'bare',
  plant: 0,
  ripe: 0,
  fruit: 0,
  stubble: 0,
  bale: false,
});

const rise = (age: number, from: number, to: number) => clamp((age - from) / (to - from), 0, 1);

/** Works out one cell. `done` tells whether a machine has passed it yet in the job given. */
export function growCell(
  out: Cell,
  crop: Crop,
  season: Season,
  age: number,
  done: (job: Job) => boolean,
): Cell {
  out.soil = 'bare';
  out.plant = out.ripe = out.fruit = out.stubble = 0;
  out.bale = false;
  if (season === 'winter') return out;
  /** The same for all that is sown in spring. */
  const sown = (plough: Job, sow: Job, size: number) => {
    out.soil = done(sow) ? 'sown' : done(plough) ? 'ploughed' : 'bare';
    if (done(sow)) out.plant = 0.1 + (size - 0.1) * rise(age, sow.to - 0.05, 1);
  };
  switch (crop) {
    case 'wheat':
      if (season === 'spring') sown(WHEAT.plough, WHEAT.sow, 0.6);
      else if (season === 'summer' && !done(WHEAT.cut)) {
        out.soil = 'sown';
        out.plant = 0.6 + 0.4 * rise(age, 0, 0.3);
        out.ripe = rise(age, 0.05, 0.32);
      } else {
        out.soil = 'stubble';
        out.stubble = 1;
        out.bale = season === 'summer' ? done(WHEAT.bale) : !done(WHEAT.fetch);
      }
      return out;
    case 'corn':
      if (season === 'spring') sown(CORN.plough, CORN.sow, 0.4);
      else if (season === 'summer' || !done(CORN.cut)) {
        out.soil = 'sown';
        out.plant = season === 'summer' ? 0.4 + 0.6 * rise(age, 0, 0.35) : 1;
        out.ripe = season === 'autumn' ? 1 : 0;
      } else {
        out.soil = 'stubble';
        out.stubble = 0.8;
      }
      return out;
    case 'tulips':
      if (season === 'spring') out.plant = 0.35 + 0.65 * rise(age, 0, 0.12);
      else if (season === 'summer') out.plant = done(TULIPS.fetch) ? 0 : 1;
      out.soil = out.plant || (season === 'autumn' && done(TULIPS.plant)) ? 'sown' : 'bare';
      return out;
    case 'pumpkins':
      if (season === 'spring') sown(PUMPKINS.plough, PUMPKINS.sow, 0.5);
      else if (season === 'summer') {
        out.soil = 'sown';
        out.plant = 0.5 + 0.5 * rise(age, 0, 0.5);
        out.fruit = 0.5 * rise(age, 0.5, 1);
      } else if (done(PUMPKINS.dig)) out.soil = 'ploughed';
      else {
        out.soil = 'sown';
        out.plant = 1;
        out.fruit = 0.5 + 0.5 * rise(age, 0, 0.15);
      }
      return out;
  }
}

export interface FieldPose {
  x: number;
  z: number;
  hx: number;
  hz: number;
  /** The right end of a row where the machine is waiting, counted from 0; -1 on its way. */
  stop: number;
  /** How far that stop is, from 0 to 1. */
  waited: number;
}
/** How long a combine stands still to be emptied, as if it had driven this far. */
const WAIT = 5;

/**
 * The way over a field with its middle at the origin: row by row from the side given by `first`,
 * and back along the left edge. It ends where it began.
 */
export class FieldWay {
  readonly length: number;
  /** Where along the way the middle of each piece of each row is, `[row][segment]`. */
  readonly cells: number[][];
  private readonly points: { x: number; z: number; at: number; stop: number }[] = [];

  constructor(
    width: number,
    depth: number,
    private readonly first: 1 | -1,
    waits: boolean,
  ) {
    const pitch = depth / ROWS;
    const edge = width / 2;
    const rowZ = (row: number) => first * (depth / 2 - (row + 0.5) * pitch);
    let at = 0;
    const go = (x: number, z: number, stop = -1, extra = 0) => {
      const last = this.points.at(-1);
      if (last) at += Math.hypot(x - last.x, z - last.z) + extra;
      this.points.push({ x, z, at, stop });
    };
    const starts: number[] = [];
    go(-edge - 0.6, rowZ(0) - first * 0.3);
    for (let row = 0; row < ROWS; row++) {
      const way = row % 2 ? -1 : 1;
      go(-way * edge, rowZ(row));
      starts.push(at);
      go(way * edge, rowZ(row));
      if (row === ROWS - 1) break;
      // Half a round into the next row.
      const middle = (rowZ(row) + rowZ(row + 1)) / 2;
      const reach = way > 0 ? 0.45 : 0.6;
      for (let i = 1; i < 6; i++) {
        const a = (i / 6) * Math.PI;
        const x = way * (edge + Math.sin(a) * reach);
        const z = middle + first * Math.cos(a) * (pitch / 2);
        go(x, z);
        if (waits && way > 0 && i === 3) go(x, z - first * 0.001, row / 2, WAIT);
      }
    }
    go(-edge - 0.45, rowZ(ROWS - 1) + first * 0.12);
    go(-edge - 0.6, rowZ(ROWS - 1) + first * 0.6);
    const { x, z } = this.points[0]!;
    go(x, z);
    this.length = at;
    this.cells = starts.map((start, row) =>
      Array.from({ length: SEGMENTS }, (_, i) => {
        const along = (i + 0.5) / SEGMENTS;
        return start + (row % 2 ? 1 - along : along) * width;
      }),
    );
  }

  /** `at` counts from the start; what lies outside the way is its nearest end. */
  pose(at: number, out: FieldPose): FieldPose {
    const { points } = this;
    let i = 1;
    while (i < points.length - 1 && points[i]!.at < at) i++;
    const a = points[i - 1]!;
    const b = points[i]!;
    const t = clamp((at - a.at) / Math.max(1e-6, b.at - a.at), 0, 1);
    out.x = a.x + (b.x - a.x) * t;
    out.z = a.z + (b.z - a.z) * t;
    out.stop = b.stop;
    out.waited = b.stop >= 0 ? t : 0;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    // Before the start it stands as it came from the last row.
    const parked = at <= 0;
    const waits = b.stop >= 0;
    out.hx = parked || waits ? 0 : (b.x - a.x) / length;
    out.hz = parked ? this.first : waits ? -this.first : (b.z - a.z) / length;
    return out;
  }

  /** The z of the end of a row where a combine is emptied. */
  stopAt(stop: number): number {
    return this.points.find((p) => p.stop === stop)?.z ?? this.points[0]!.z;
  }
}
