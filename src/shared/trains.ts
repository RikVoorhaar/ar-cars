import type { CarRecord } from './api.ts';
import { vehicleById } from './vehicles/index.ts';

export interface TrainRecord {
  /** What pulls it: a steam engine, or a red train, metro or tram that takes wagons in its middle. */
  engine: CarRecord;
  /** From front to back. */
  wagons: CarRecord[];
}
export interface Trains {
  /** Newest first. */
  trains: TrainRecord[];
  /** Wagons that wait in the rail yard. */
  yard: CarRecord[];
}

export const isWagon = (car: Pick<CarRecord, 'vehicleType'>): boolean =>
  vehicleById(car.vehicleType)?.rail?.role === 'wagon';
export const isEngine = (car: Pick<CarRecord, 'vehicleType'>): boolean =>
  !isWagon(car) && !!vehicleById(car.vehicleType)?.rail;

/** The wagons of an engine, from front to back. Also of a parked one, which does not pull them now. */
export const wagonsOf = (cars: readonly CarRecord[], engine: string): CarRecord[] =>
  cars.filter((c) => c.train === engine && !c.parked).sort((a, b) => a.place - b.place);

/** The trains of all cars that are not parked. A wagon whose engine is parked waits in the yard. */
export function trainsOf(cars: readonly CarRecord[]): Trains {
  const here = cars.filter((c) => !c.parked);
  const trains = here
    .filter(isEngine)
    .reverse()
    .map((engine) => ({ engine, wagons: [] as CarRecord[] }));
  const byId = new Map(trains.map((t) => [t.engine.id, t]));
  const yard: CarRecord[] = [];
  // Sorting is stable, so older ones go first in the same place.
  for (const wagon of here.filter(isWagon).sort((a, b) => a.place - b.place))
    (byId.get(wagon.train ?? '')?.wagons ?? yard).push(wagon);
  return { trains, yard };
}
