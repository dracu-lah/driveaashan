/**
 * The player's vehicles that load only when chosen, by `vehicle.model`. A new one
 * is its own file and one line here. Cars and two-wheelers are in the first
 * script and are built by `greyScene.ts`.
 */
import type { Group } from 'three';
import type { GearControl, PlayerState } from '../../sim/types.ts';
import type { ControlsView } from '../player/controlsView.ts';
import type { RideLook } from '../player/playerBike.ts';

export interface PlayerVehicle {
  car: Group;
  /** `userData.mirrors` are its glasses, as `createMirrors` takes them. */
  cabin: Group;
  update(player: PlayerState, ride?: RideLook): void;
}

export interface VehiclePart {
  make(): PlayerVehicle;
  /** Its hands and feet view, if the shared ones do not fit its gear control. */
  controls?(control: GearControl): ControlsView;
}

const loaders = new Map<string, () => Promise<VehiclePart>>([
  ['auto', () => import('./auto.ts').then((m) => m.autoPart)],
  ['bus', () => import('./bus.ts').then((m) => m.busPart)],
  ['lorry', () => import('./lorry.ts').then((m) => m.lorryPart)],
  ['goodsCarrier', () => import('./goods.ts').then((m) => m.goodsCarrierPart)],
]);
const parts = new Map<string, VehiclePart>();

/** The part of a model, once `loadVehicle` has fetched it. */
export function vehiclePart(model: string): VehiclePart | undefined {
  return parts.get(model);
}

/** Fetches the model's part, or gives null when there is nothing to wait for. */
export function loadVehicle(model: string): Promise<void> | null {
  const load = loaders.get(model);
  if (!load || parts.has(model)) return null;
  return load().then((part) => void parts.set(model, part));
}
