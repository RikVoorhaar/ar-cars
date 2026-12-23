import type { CarRecord, LiveMessage } from '../shared/api.ts';
import { FLEET, STARTERS, TOWN_BUSES } from '../shared/starters.ts';
import { vehicleById } from '../shared/vehicles/index.ts';
import type { Town } from './town/types.ts';
import { createVehicle } from './vehicle/createVehicle.ts';
import { vividDrawing } from './vehicle/vivid.ts';

/** The port's own boats make room when there are more scanned ones than this can hold. */
const HARBORED = 8;

/** Starter cars leave one by one when more than this many cars would be driving. */
const LIVELY = 6;

type Drivable = Pick<CarRecord, 'id' | 'vehicleType' | 'drawingUrl'>;

/** Mirrors the server's car list into the town, with starter cars while it is still quiet. */
export class Garage {
  /** Every car the server knows, oldest first. */
  cars: CarRecord[] = [];
  private inTown = new Set<string>();
  private greeted = false;
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private town: Town,
    private onChange: (cars: CarRecord[]) => void,
  ) {}

  handle(m: LiveMessage): void {
    switch (m.type) {
      case 'hello': {
        const known = new Set(this.cars.map((c) => c.id));
        const current = new Set(m.cars.map((c) => c.id));
        this.cars = m.cars;
        for (const id of [...this.inTown])
          if (!current.has(id) && ![...STARTERS, ...TOWN_BUSES, ...FLEET].some((s) => s.id === id))
            this.leave(id);
        for (const car of m.cars) this.apply(car, this.greeted && !known.has(car.id));
        this.greeted = true;
        break;
      }
      case 'car-added':
        this.add(m.car);
        return;
      case 'car-updated':
        this.cars = this.cars.map((c) => (c.id === m.car.id ? m.car : c));
        this.apply(m.car, true);
        break;
      case 'car-removed':
        this.cars = this.cars.filter((c) => c.id !== m.id);
        this.leave(m.id);
        break;
    }
    this.fillUp();
    this.onChange(this.cars);
  }

  /** Also called with the upload's response, in case the live connection is down. */
  add(car: CarRecord): void {
    if (this.cars.some((c) => c.id === car.id)) return;
    this.cars = [...this.cars, car];
    this.apply(car, true);
    this.fillUp();
    this.onChange(this.cars);
  }

  /** What drives here under this id, starters included. */
  vehicleType(id: string): string | undefined {
    return [...this.cars, ...STARTERS, ...TOWN_BUSES, ...FLEET].find((c) => c.id === id)
      ?.vehicleType;
  }

  private fillUp(): void {
    const here = this.cars.filter((c) => !c.parked).map((c) => vehicleById(c.vehicleType));
    const driving = here.filter((def) => !def?.rail && !def?.boat).length;
    const boats = here.filter((def) => def?.boat).length;
    FLEET.forEach((boat, i) => {
      if (i >= HARBORED - boats) this.leave(boat.id);
      else if (!this.inTown.has(boat.id)) void this.enter(boat, false);
    });
    for (const bus of TOWN_BUSES) if (!this.inTown.has(bus.id)) void this.enter(bus, false);
    STARTERS.forEach((starter, i) => {
      if (i >= LIVELY - driving) this.leave(starter.id);
      else if (!this.inTown.has(starter.id)) void this.enter(starter, false);
    });
  }

  private apply(car: CarRecord, entrance: boolean): void {
    if (car.parked) this.leave(car.id);
    else if (!this.inTown.has(car.id)) void this.enter(car, entrance);
  }

  private leave(id: string): void {
    if (this.inTown.delete(id)) this.town.removeCar(id);
  }

  /** Building a car takes a while on a phone, so build at most one per frame. */
  private turn(): Promise<void> {
    this.queue = this.queue.then(() => new Promise((resolve) => setTimeout(resolve, 16)));
    return this.queue;
  }

  private async enter(car: Drivable, entrance: boolean): Promise<void> {
    const def = vehicleById(car.vehicleType);
    if (!def) return;
    this.inTown.add(car.id);
    try {
      const loaded = await loadImage(car.drawingUrl);
      await this.turn();
      // It may have been removed or parked while the drawing was loading.
      if (!this.inTown.has(car.id)) return;
      // The town's own cars are bright already.
      const scanned = this.cars.some((c) => c.id === car.id);
      const image = scanned ? vividDrawing(loaded) : loaded;
      if (def.rail) {
        const cars = [createVehicle(def, image)];
        if (def.rail.role === 'unit') cars.push(createVehicle(def, image));
        this.town.addTrain(car.id, cars, def.rail, { entrance });
      } else if (def.boat) this.town.addBoat(car.id, createVehicle(def, image), { entrance });
      else this.town.addCar(car.id, createVehicle(def, image), { entrance });
    } catch (e) {
      console.error('Could not load car', car.id, e);
      this.inTown.delete(car.id);
    }
  }
}

async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}
