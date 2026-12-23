import type { CrossingControl } from '../layoutTypes.ts';

/** One street that several lines cross: it is closed as long as any of them needs it. */
export class SharedCrossing {
  private readonly needs: boolean[] = [];
  private shut = false;

  constructor(
    private readonly control: CrossingControl,
    readonly id: number,
  ) {}

  get closed(): boolean {
    return this.shut;
  }

  /** What one of the lines gets to control. */
  join(): CrossingControl {
    const { control, needs } = this;
    const line = needs.push(false) - 1;
    return {
      setCrossingClosed: (id, closed) => {
        needs[line] = closed;
        const shut = needs.includes(true);
        if (shut === this.shut) return;
        this.shut = shut;
        control.setCrossingClosed(id, shut);
      },
      isCrossingOccupied: (id) => control.isCrossingOccupied(id),
    };
  }
}

/** What a line gets to control when it crosses several of these streets. */
export function joinAll(crossings: readonly SharedCrossing[]): CrossingControl {
  const joined = new Map(crossings.map((c) => [c.id, c.join()]));
  return {
    setCrossingClosed: (id, closed) => joined.get(id)?.setCrossingClosed(id, closed),
    isCrossingOccupied: (id) => joined.get(id)?.isCrossingOccupied(id) ?? false,
  };
}
