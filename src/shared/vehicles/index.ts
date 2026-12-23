import { car } from './car.ts';
import type { VehicleDef, VehicleType } from './types.ts';

export * from './types.ts';

/** Vehicles that exist so far. */
export const VEHICLES: readonly VehicleDef[] = [car];

export function vehicleByPageIndex(index: number): VehicleDef | undefined {
  return VEHICLES.find((v) => v.pageIndex === index);
}
export function vehicleById(id: VehicleType | string): VehicleDef | undefined {
  return VEHICLES.find((v) => v.id === id);
}
