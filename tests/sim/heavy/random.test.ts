/** 10,000 random drives: whatever was done, the vehicle can always drive off again. */
import { describe, expect, it } from 'vitest';
import { nextRandom } from '../../../src/sim/rng.ts';
import type { DriveInput, PlayerState, Vehicle } from '../../../src/sim/types.ts';
import { VEHICLES } from '../../../src/sim/vehicle/index.ts';
import { stepVehicle, type VehicleConditions } from '../../../src/sim/vehicle/step.ts';
import { DT, makeInput, makePlayer } from '../vehicle/drive.ts';

const heavy: Vehicle[] = ['bus', 'schoolBus', 'van', 'lorry', 'goodsCarrier', 'tipper'].map((id) => VEHICLES[id]!);
const RUNS = 10_000;

function drive(seed: number): { player: PlayerState; vehicle: Vehicle; conditions: VehicleConditions; manual: boolean } {
  const rng = { rng: seed };
  const random = () => nextRandom(rng);
  const vehicle = heavy[seed % heavy.length]!;
  const manual = seed % 3 === 0;
  const conditions: VehicleConditions = {
    slope: (random() - 0.5) * 0.16, limit: Infinity, brakeScale: seed % 2 ? 1 : 0.6, ayMax: vehicle.ayMax, aim: null,
    gearbox: manual ? 'manual' : 'auto',
  };
  const player = {
    ...makePlayer(random() * 40),
    load: Math.floor(random() * ((vehicle.loads?.length ?? 0) + 1)) - 1,
    air: (vehicle.air?.full ?? 0) * random(),
    heat: random(),
  };
  const input = makeInput();
  for (let phase = 0; phase < 8; phase++) {
    const next: Partial<DriveInput> = {
      steer: random() * 2 - 1,
      throttle: random() < 0.5 ? random() : 0,
      brake: random() < 0.4 ? random() : 0,
      clutch: manual && random() < 0.4 ? random() : 0,
      handbrake: random() < 0.1,
      holdSpeed: random() < 0.4,
    };
    Object.assign(input, next);
    const pumping = random() < 0.2;
    const pedal = input.brake;
    for (let step = 0; step < 20; step++) {
      if (pumping) input.brake = step % 6 < 3 ? 1 : pedal;
      input.gear = step === 0 && random() < 0.3 ? (['D', 'R', 'N', 'up', 'down'] as const)[Math.floor(random() * 5)]! : null;
      stepVehicle(player, input, vehicle, conditions, DT);
    }
  }
  return { player, vehicle, conditions, manual };
}

/** A patient driver on the flat: off the pedals, wait for air, start the engine, move off. */
function movesOff(player: PlayerState, vehicle: Vehicle, conditions: VehicleConditions, manual: boolean): boolean {
  const flat = { ...conditions, slope: 0 };
  const given = makeInput();
  const step = (seconds: number, part: Partial<DriveInput>) => {
    Object.assign(given, makeInput(part));
    for (let i = 0; i < Math.round(seconds / DT); i++) {
      stepVehicle(player, given, vehicle, flat, DT);
      given.gear = null;
    }
  };
  for (let i = 0; i < 60 && player.speed !== 0; i++) step(1, { brake: 0.4, clutch: 1 });
  if (vehicle.air) for (let i = 0; i < 60 && player.air < vehicle.air.warn; i++) step(1, { clutch: 1 });
  if (manual) {
    step(1.5, { clutch: 1, gear: 0 });
    step(0.5, { clutch: 1, gear: 1 });
    for (let i = 0; i < 60; i++) step(0.05, { clutch: 1 - i / 60, throttle: 0.6 });
    step(3, { throttle: 0.8 });
  } else step(4, { throttle: 1, gear: 'D' });
  return player.speed > 0.5;
}

describe('random heavy drives', () => {
  it('stay in range and never get stuck', () => {
    const stuck: number[] = [];
    for (let seed = 1; seed <= RUNS; seed++) {
      const { player, vehicle, conditions, manual } = drive(seed);
      const numbers = [player.x, player.z, player.speed, player.heading, player.air, player.heat, player.gear, player.rpm];
      const sound = numbers.every(Number.isFinite) && player.heat >= 0 && player.heat <= 1 && player.air >= 0;
      if (!sound || !movesOff(player, vehicle, conditions, manual)) stuck.push(seed);
    }
    expect(stuck).toEqual([]);
  }, 240_000);

  it('gives the same drive twice', () => {
    for (let seed = 1; seed <= 30; seed++) expect(drive(seed).player).toEqual(drive(seed).player);
  });
});
