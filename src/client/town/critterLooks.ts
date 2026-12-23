import type { Season } from '../../shared/climate.ts';

/** Animals to look for. Each season has a family of its own, and every kind looks different. */
export type Family = 'frog' | 'butterfly' | 'beetle' | 'bird';
export interface CritterLook {
  family: Family;
  name: string;
  main: string;
  /** Spots, stripes or the wings of a bird. */
  second: string;
  /** The belly of a frog or a bird. */
  third: string;
  /** Birds only: the top of the head and the cheeks. */
  cap?: string;
  cheek?: string;
  /** Birds that fish or knock on trees have a long one. */
  longBeak?: boolean;
  /** Beetles only. */
  pattern?: 'spots' | 'stripes' | 'shiny' | 'horns';
}

const frog = (name: string, main: string, second: string, third: string): CritterLook => ({
  family: 'frog',
  name,
  main,
  second,
  third,
});
const butterfly = (name: string, main: string): CritterLook => ({
  family: 'butterfly',
  name,
  main,
  second: '#ffffff',
  third: main,
});
const beetle = (
  name: string,
  main: string,
  second: string,
  pattern: CritterLook['pattern'],
): CritterLook => ({ family: 'beetle', name, main, second, third: '#2b2430', pattern });
const bird = (
  name: string,
  main: string,
  second: string,
  third: string,
  cap: string,
  cheek: string,
  longBeak = false,
): CritterLook => ({ family: 'bird', name, main, second, third, cap, cheek, longBeak });

export const CRITTERS: readonly CritterLook[] = [
  butterfly('pink butterfly', '#ff5da2'),
  butterfly('blue butterfly', '#3d8bfd'),
  butterfly('yellow butterfly', '#ffb02e'),
  butterfly('purple butterfly', '#9b5de5'),
  butterfly('green butterfly', '#22c3a6'),
  butterfly('orange butterfly', '#ff6b4a'),
  frog('green frog', '#4fc04a', '#2f8f3e', '#e2f7b8'),
  frog('blue frog', '#2f7df0', '#17233f', '#8fd0ff'),
  frog('yellow frog', '#ffd21f', '#2b2430', '#fff3a8'),
  frog('red frog', '#f0483e', '#8c1d2b', '#ffd0b8'),
  frog('brown toad', '#a5763f', '#6b4a2f', '#f0dcb0'),
  frog('striped frog', '#ff8a2a', '#2f8f3e', '#fff1c8'),
  beetle('red ladybird', '#f0342e', '#2b2430', 'spots'),
  beetle('yellow ladybird', '#ffd21f', '#2b2430', 'spots'),
  beetle('green beetle', '#19b56a', '#a5ffce', 'shiny'),
  beetle('blue beetle', '#3a5ff0', '#b3c8ff', 'shiny'),
  beetle('stag beetle', '#7a4526', '#b9793f', 'horns'),
  beetle('striped beetle', '#ff8a1f', '#2b2430', 'stripes'),
  bird('robin', '#94714e', '#6f543a', '#ff7430', '#94714e', '#ff7430'),
  bird('blue tit', '#76ab5e', '#2f6fd0', '#ffe04a', '#3d8bfd', '#ffffff'),
  bird('great tit', '#7f9f4c', '#5f7ea8', '#ffd92e', '#262530', '#ffffff'),
  bird('bullfinch', '#8d97a8', '#363a48', '#f2545b', '#262530', '#f2545b'),
  bird('goldfinch', '#c69a62', '#ffd21f', '#fff1dd', '#e03a3a', '#ffffff'),
  bird('kingfisher', '#1f9fe0', '#1668b8', '#ff8a2a', '#1668b8', '#ff8a2a', true),
  bird('woodpecker', '#363240', '#ffffff', '#fff1dd', '#e6352f', '#ffffff', true),
  bird('chaffinch', '#a8643c', '#4a4452', '#f0a080', '#6f8fb5', '#f0a080'),
];

export const FAMILY_OF: Record<Season, Family> = {
  spring: 'frog',
  summer: 'butterfly',
  autumn: 'beetle',
  winter: 'bird',
};

/** Indices into CRITTERS. */
export const kindsOf = (family: Family): number[] =>
  CRITTERS.flatMap((look, i) => (look.family === family ? [i] : []));
