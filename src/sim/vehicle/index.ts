/** Every vehicle's data, one file for each kind in `data/`. */
import type { Vehicle, VehicleId } from '../types.ts';
import { auto, electricAuto, goodsAuto } from './data/auto.ts';
import { bus, schoolBus, van } from './data/bus.ts';
import { larger, small } from './data/car.ts';
import { goodsCarrier, lorry, tipper } from './data/lorry.ts';
import { motorcycle, scooter } from './data/twoWheeler.ts';

export { CAR_CONTROL } from './data/controls.ts';

export const CARS: Record<VehicleId, Vehicle> = { small, larger };

export const VEHICLES: Record<VehicleId, Vehicle> = {
  ...CARS,
  scooter,
  motorcycle,
  auto,
  electricAuto,
  goodsAuto,
  bus,
  schoolBus,
  van,
  lorry,
  goodsCarrier,
  tipper,
};
