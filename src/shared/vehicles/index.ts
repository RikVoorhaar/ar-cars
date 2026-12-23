import { ambulance } from './ambulance.ts';
import { bus } from './bus.ts';
import { car } from './car.ts';
import { carriage } from './carriage.ts';
import { citybus } from './citybus.ts';
import { comet } from './comet.ts';
import { firetruck } from './firetruck.ts';
import { freightwagon } from './freightwagon.ts';
import { icecream } from './icecream.ts';
import { metrotrain } from './metrotrain.ts';
import { monstertruck } from './monstertruck.ts';
import { pickup } from './pickup.ts';
import { police } from './police.ts';
import { racecar } from './racecar.ts';
import { redtrain } from './redtrain.ts';
import { steamengine } from './steamengine.ts';
import { tram } from './tram.ts';
import type { VehicleDef, VehicleType } from './types.ts';
import { van } from './van.ts';
import { sailboat } from './sailboat.ts';
import { tugboat } from './tugboat.ts';
import { ferry } from './ferry.ts';
import { submarine } from './submarine.ts';
import { pirateship } from './pirateship.ts';
import { containership } from './containership.ts';
import { dumptruck } from './dumptruck.ts';
import { garbagetruck } from './garbagetruck.ts';
import { excavator } from './excavator.ts';
import { tractor } from './tractor.ts';
import { farmtrailer } from './farmtrailer.ts';
import { combine } from './combine.ts';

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
  citybus,
  steamengine,
  carriage,
  freightwagon,
  redtrain,
  metrotrain,
  tram,
  sailboat,
  tugboat,
  ferry,
  submarine,
  pirateship,
  containership,
  dumptruck,
  garbagetruck,
  excavator,
  tractor,
  farmtrailer,
  combine,
];

export function vehicleByPageIndex(index: number): VehicleDef | undefined {
  return VEHICLES.find((v) => v.pageIndex === index);
}
export function vehicleById(id: VehicleType | string): VehicleDef | undefined {
  return VEHICLES.find((v) => v.id === id);
}
