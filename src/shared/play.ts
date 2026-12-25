/** From when until when somebody played, in milliseconds since 1970. */
export type Span = readonly [from: number, to: number];

/** What `GET /api/play` answers. `first` is when the counting started, if it did. */
export interface PlayHistory {
  first: number | null;
  spans: Span[];
}

/** Longest period that can be asked for, and how old something may be when it is reported. */
export const LONGEST_PERIOD = 400 * 24 * 3_600_000;
export const LATEST_REPORT = 30 * 24 * 3_600_000;
export const MOST_SPANS = 200;

/** For spans that touch: clocks of devices are corrected by a few milliseconds now and then. */
export const TOUCHING = 1000;

/** How much of the spans lies between each edge and the next, in milliseconds. */
export function between(spans: readonly Span[], edges: readonly number[]): number[] {
  return edges.slice(1).map((end, i) => {
    const start = edges[i]!;
    return spans.reduce(
      (sum, [from, to]) => sum + Math.max(0, Math.min(to, end) - Math.max(from, start)),
      0,
    );
  });
}
