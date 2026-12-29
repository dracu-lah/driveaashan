/**
 * Auto-rickshaws: the load, the speed limit and tipping.
 * Three wheels and the handlebar need nothing here: they are the data.
 */
import type { Vehicle } from '../types.ts';
import type { FamilyStep } from './family.ts';
import { stepLift } from './tip.ts';

/** Each vehicle with each of its loads, made once. */
const copies = new Map<Vehicle, Vehicle[]>();

/** The vehicle as it drives with this load: `player.load`, -1 empty. */
export function loadedVehicle(vehicle: Vehicle, index: number): Vehicle {
  let made = copies.get(vehicle);
  if (!made) copies.set(vehicle, (made = []));
  return (made[index + 1] ??= withLoad(vehicle, index));
}

function withLoad(vehicle: Vehicle, index: number): Vehicle {
  const load = vehicle.loads?.[index];
  const mass = vehicle.mass + (load?.mass ?? 0);
  const brake = vehicle.brakeForce ? Math.min(vehicle.brake, vehicle.brakeForce / mass) : vehicle.brake;
  if (!load && brake === vehicle.brake) return vehicle;
  const cg = load && vehicle.cg ? { height: load.cgHeight ?? vehicle.cg.height, ahead: load.cgAhead ?? vehicle.cg.ahead } : vehicle.cg;
  return { ...vehicle, mass, brake, cg };
}

/** Speed before the drive step, m/s: what the step takes off is the braking. */
let before = 0;

export const threeWheeler: FamilyStep = {
  before(step) {
    const { player, vehicle, conditions } = step;
    step.vehicle = loadedVehicle(vehicle, player.load);
    if (vehicle.topKmh) conditions.limit = Math.min(conditions.limit, vehicle.topKmh / 3.6);
    before = Math.abs(player.speed);
  },
  after({ player, vehicle, events, dt }) {
    const braking = Math.max(0, before - Math.abs(player.speed)) / dt;
    stepLift(player, vehicle, braking, dt, events);
  },
};
