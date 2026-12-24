import type { CarRecord, LiveMessage } from '../shared/api.ts';
import { TEXTURE } from '../shared/page.ts';
import { trainsOf } from '../shared/trains.ts';
import { FLEET, STARTERS, TOWN_BUSES } from '../shared/starters.ts';
import { vehicleById } from '../shared/vehicles/index.ts';
import type { Town } from './town/types.ts';
import { createVehicle } from './vehicle/createVehicle.ts';
import type { Vehicle } from './vehicle/types.ts';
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
  /** What was built for each car in town, and which drawing is on it. */
  private built = new Map<string, { vehicles: Vehicle[]; drawingUrl: string }>();
  private greeted = false;
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private town: Town,
    private onChange: (cars: CarRecord[]) => void,
  ) {}

  handle(m: Exclude<LiveMessage, { type: 'climate' }>): void {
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
      case 'cars-updated': {
        const changed = new Map(m.cars.map((c) => [c.id, c]));
        this.cars = this.cars.map((c) => changed.get(c.id) ?? c);
        for (const car of m.cars) this.apply(car, false);
        break;
      }
    }
    this.changed();
  }

  /** Also called with the upload's response, in case the live connection is down. */
  add(car: CarRecord): void {
    if (this.cars.some((c) => c.id === car.id)) return;
    this.cars = [...this.cars, car];
    this.apply(car, true);
    this.changed();
  }

  private changed(): void {
    this.fillUp();
    this.town.coupleTrains(
      new Map(trainsOf(this.cars).trains.map((t) => [t.engine.id, t.wagons.map((w) => w.id)])),
    );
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
    else if (this.built.has(car.id)) void this.repaint(car);
    else if (!this.inTown.has(car.id)) void this.enter(car, entrance);
  }

  private leave(id: string): void {
    this.built.delete(id);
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
      const image = await this.picture(car);
      await this.turn();
      // It may have been removed or parked while the drawing was loading.
      if (!this.inTown.has(car.id) || this.built.has(car.id)) return;
      const vehicles = [createVehicle(def, image)];
      if (def.rail?.role === 'unit') vehicles.push(createVehicle(def, image, { lights: 'rear' }));
      this.built.set(car.id, { vehicles, drawingUrl: car.drawingUrl });
      if (def.rail) {
        this.town.addTrain(car.id, vehicles, def.rail, { entrance });
      } else if (def.boat) this.town.addBoat(car.id, vehicles[0]!, { entrance });
      else this.town.addCar(car.id, vehicles[0]!, { entrance });
      // It may have been changed in the meantime.
      const now = this.cars.find((c) => c.id === car.id);
      if (now) void this.repaint(now);
    } catch (e) {
      console.error('Could not load car', car.id, e);
      this.inTown.delete(car.id);
    }
  }

  /** A changed drawing goes on the car while it keeps driving. */
  private async repaint(car: CarRecord): Promise<void> {
    const mine = this.built.get(car.id);
    if (!mine || mine.drawingUrl === car.drawingUrl) return;
    const before = mine.drawingUrl;
    mine.drawingUrl = car.drawingUrl;
    try {
      const image = await this.picture(car);
      await this.turn();
      if (this.built.get(car.id) !== mine || mine.drawingUrl !== car.drawingUrl) return;
      for (const vehicle of mine.vehicles) {
        vehicle.repaint(image);
        vehicle.hop();
      }
    } catch (e) {
      console.error('Could not load the new drawing', car.id, e);
      if (mine.drawingUrl === car.drawingUrl) mine.drawingUrl = before;
    }
  }

  /** Scans are made brighter. The town's own cars and those drawn in the app are bright already. */
  private async picture(car: Drivable): Promise<TexImageSource> {
    const image = await loadImage(car.drawingUrl);
    const scanned = this.cars.some((c) => c.id === car.id && !c.drawn);
    return scanned ? vividDrawing(image) : image;
  }
}

/** The drawing on a car as it looks in town, to go on drawing on it. */
export async function loadPicture(car: CarRecord): Promise<ImageData> {
  const image = await loadImage(car.drawingUrl);
  let canvas: HTMLCanvasElement;
  if (car.drawn) {
    canvas = document.createElement('canvas');
    canvas.width = TEXTURE.width;
    canvas.height = TEXTURE.height;
    canvas.getContext('2d')!.drawImage(image, 0, 0);
  } else canvas = vividDrawing(image);
  return canvas.getContext('2d')!.getImageData(0, 0, TEXTURE.width, TEXTURE.height);
}

async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}
