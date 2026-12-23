import { ambulance } from './ambulance.ts';
import { bus } from './bus.ts';
import { car } from './car.ts';
import { comet } from './comet.ts';
import { firetruck } from './firetruck.ts';
import { icecream } from './icecream.ts';
import { monstertruck } from './monstertruck.ts';
import { pickup } from './pickup.ts';
import { police } from './police.ts';
import { racecar } from './racecar.ts';
import type { VehicleDef, VehicleType } from './types.ts';
import { van } from './van.ts';

export * from './types.ts';

/** All vehicles, in the order of VEHICLE_TYPES. */
export const VEHICLES: readonly VehicleDef[] = [
  car,
  van,
  pickup,
  bus,
  firetruck,
  police,
  ambulance,
  monstertruck,
  racecar,
  icecream,
  comet,
];

export function vehicleByPageIndex(index: number): VehicleDef | undefined {
  return VEHICLES.find((v) => v.pageIndex === index);
}
export function vehicleById(id: VehicleType | string): VehicleDef | undefined {
  return VEHICLES.find((v) => v.id === id);
}
