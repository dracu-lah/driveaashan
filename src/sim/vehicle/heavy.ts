/**
 * Bus, van and lorry: the load, the governed
 * speed, air brakes, brake heat and "hold speed". The door is `player.door`,
 * which every vehicle has; tail swing and off-tracking come from the data.
 */
import type { Vehicle } from '../types.ts';
import { stepAir } from './air.ts';
import { dragForce, SELECT_SPEED } from './automatic.ts';
import type { FamilyStep } from './family.ts';
import { HOLD_RPM, roadRpm } from './shift.ts';
import { loadedVehicle } from './threeWheeler.ts';

const GRAVITY = 9.81;
/** A held gear is kept this far over, so that it does not hunt. Our choice. */
const HOLD_SLACK = 150;
/** Below this "hold speed" leaves the gears alone, m/s. Our choice. */
const HOLD_FROM = 2;

/** Joules that take the drums from cold to fully hot. G */
const HEAT_FULL = 3_000_000;
/** Seconds of first-order cooling. G */
const COOLING = 120;
/** Heat at which the fade starts. G */
export const FADE_FROM = 0.3;
/** Most the heat takes away. */
const FADE_MOST = 0.4;

/** Share of the brake that is left at this heat. */
export function fade(heat: number): number {
  return 1 - (FADE_MOST * Math.max(0, heat - FADE_FROM)) / (1 - FADE_FROM);
}

/** The lowest gear the engine may turn in at this speed, or the one held just over it. */
function holdGear(vehicle: Vehicle, speed: number, gear: number): number {
  let lowest = 1;
  while (lowest < vehicle.gears.length && roadRpm(vehicle, lowest, speed) > HOLD_RPM) lowest++;
  return gear === lowest - 1 && gear > 0 && roadRpm(vehicle, gear, speed) <= HOLD_RPM + HOLD_SLACK ? gear : lowest;
}

export const heavy: FamilyStep = {
  before(step) {
    const { player, input, conditions, events, dt } = step;
    const vehicle = loadedVehicle(step.vehicle, player.load);
    step.vehicle = vehicle;
    if (vehicle.topKmh) conditions.limit = Math.min(conditions.limit, vehicle.topKmh / 3.6);
    player.holdSpeed = input.holdSpeed;
    if (vehicle.air) {
      stepAir(player, input, vehicle, events, dt);
      conditions.brakeScale *= fade(player.heat);
    }
    if (!input.holdSpeed) return;
    const speed = player.speed;

    // In easy ride the vehicle takes the low gear itself. With gears the driver changes down, and this is the exhaust brake alone.
    if (conditions.gearbox !== 'manual' && conditions.gearbox !== 'choose' && player.selector === 'D' && speed > HOLD_FROM) {
      conditions.gearbox = 'choose';
      input.gear = holdGear(vehicle, speed, player.gear);
    }

    // The exhaust brake takes up what the slope would add, as far as the gear lets it.
    const engaged = player.gear > 0 && !player.stalled && input.clutch < 0.5 && speed > SELECT_SPEED;
    if (!vehicle.retarderNm || !engaged || input.throttle > 0) return;
    const most = (vehicle.retarderNm * vehicle.gears[player.gear - 1]! * vehicle.finalDrive) / vehicle.wheelRadius;
    const weight = vehicle.mass * GRAVITY;
    const downhill = -weight * (Math.sin(conditions.slope) + vehicle.rolling) - dragForce(vehicle, speed);
    const force = Math.max(0, Math.min(most, downhill));
    conditions.slope = Math.asin(Math.sin(conditions.slope) + force / weight);
  },
  after({ player, vehicle, dt }) {
    if (!vehicle.air) return;
    const power = vehicle.mass * player.brake * vehicle.brake * Math.abs(player.speed);
    player.heat = Math.max(0, Math.min(1, player.heat + (power / HEAT_FULL - player.heat / COOLING) * dt));
  },
};
