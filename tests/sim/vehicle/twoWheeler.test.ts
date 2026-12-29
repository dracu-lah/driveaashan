/** The scooter and the motorcycle through `stepVehicle`. */
import { describe, expect, it } from 'vitest';
import { nextRandom } from '../../../src/sim/rng.ts';
import type { DriveInput, PlayerState, SimEvent, Vehicle } from '../../../src/sim/types.ts';
import { VEHICLES } from '../../../src/sim/vehicle/index.ts';
import { eyePoint } from '../../../src/sim/vehicle/shape.ts';
import { stepVehicle, type VehicleConditions } from '../../../src/sim/vehicle/step.ts';
import { DT, makeInput, makePlayer } from './drive.ts';

const { scooter, motorcycle } = VEHICLES;

function ground(part: Partial<VehicleConditions> = {}): VehicleConditions {
  return { slope: 0, limit: Infinity, brakeScale: 1, ayMax: 3.5, aim: null, ...part };
}

function ride(
  player: PlayerState,
  vehicle: Vehicle,
  seconds: number,
  input: Partial<DriveInput> = {},
  conditions = ground(),
  events: SimEvent[] = [],
): SimEvent[] {
  const given = makeInput(input);
  for (let i = 0; i < Math.round(seconds / DT); i++) stepVehicle(player, given, vehicle, conditions, DT, events);
  return events;
}

/** Metres to stop from 30 km/h. */
function stop(vehicle: Vehicle, input: Partial<DriveInput>, conditions = ground()): number {
  const player = makePlayer(30);
  const given = makeInput(input);
  let metres = 0;
  while (player.speed > 0) {
    stepVehicle(player, given, vehicle, conditions, DT);
    metres += player.speed * DT;
  }
  return metres;
}

describe.each([scooter, motorcycle])('$id', (vehicle) => {
  const rear = { brake: 1 };
  const front = { frontBrake: 1 };
  const both = { brake: 1, frontBrake: 1 };

  it.each([
    ['dry', 1, [12.2, 7.5, 5.1]],
    ['wet', 0.8, [18.9, 16.1, 8.8]],
  ])('stops within a tenth of the brake table, %s', (_, brakeScale, table) => {
    [rear, front, both].forEach((input, i) => {
      const got = stop(vehicle, input, ground({ brakeScale }));
      expect(Math.abs(got - table[i]) / table[i], `${got.toFixed(1)} for ${table[i]}`).toBeLessThan(0.1);
    });
  });

  it('takes the grip of the ground under the wheels', () => {
    const on = (under: 'wet' | 'gravel') => stop(vehicle, both, ground({ ground: { front: under, rear: under } }));
    expect(on('wet')).toBeCloseTo(stop(vehicle, both, ground({ brakeScale: 0.8 })), 1);
    expect(Math.abs(on('gravel') - 11.8) / 11.8).toBeLessThan(0.1);
    const half = stop(vehicle, both, ground({ ground: { front: 'gravel', rear: 'paved' } }));
    expect(half).toBeGreaterThan(5.5);
    expect(half).toBeLessThan(11);
  });

  it('turns its front wheel on the published circle at full lock', () => {
    const player = makePlayer(5);
    ride(player, vehicle, 1.5, { steer: 1, throttle: 0.05 });
    const radius = vehicle.wheelbase / Math.sin(player.steer);
    expect(Math.abs(radius - (vehicle.id === 'scooter' ? 1.96 : 1.92))).toBeLessThan(0.05);
  });

  it('leans 19 to 20 degrees at 25 km/h on a 14 m radius, and the eye goes with it', () => {
    const player = makePlayer(25);
    player.steer = Math.atan(vehicle.wheelbase / 14);
    stepVehicle(player, makeInput(), vehicle, ground({ aim: { alpha: Math.asin(6 / 28), lookahead: 6 } }), DT);
    expect(player.lean).toBeGreaterThan(0);
    for (let i = 0; i < 30; i++) {
      player.speed = 25 / 3.6;
      stepVehicle(player, makeInput(), vehicle, ground({ aim: { alpha: Math.asin(6 / 28), lookahead: 6 } }), DT);
    }
    const degrees = (player.lean * 180) / Math.PI;
    expect(degrees).toBeGreaterThan(19);
    expect(degrees).toBeLessThan(20);
    const eye = eyePoint({ x: 0, y: 0, z: 0, heading: 0, lean: player.lean }, vehicle);
    expect(eye.x).toBeCloseTo(vehicle.eye.height * Math.sin(player.lean), 6);
  });

  it('moves the bars more slowly at speed, and stays under ayMax', () => {
    const slow = makePlayer(8);
    const fast = makePlayer(40);
    ride(slow, vehicle, 0.2, { steer: 1 });
    ride(fast, vehicle, 0.2, { steer: 1 });
    expect(fast.steer).toBeLessThan(slow.steer / 4);
    ride(fast, vehicle, 2, { steer: 1, throttle: 0.2 });
    expect((fast.speed ** 2 * Math.tan(fast.steer)) / vehicle.wheelbase).toBeLessThan(3.6);
  });

  it('puts one foot down when stopped and lifts it to go', () => {
    const player = makePlayer();
    const events = ride(player, vehicle, 1);
    expect(player.footDown).toBe(true);
    expect(events.filter((e) => e.type === 'footDown')).toHaveLength(1);
    ride(player, vehicle, 1, { throttle: 0.3 });
    expect(player.footDown).toBe(false);
  });

  it('stays up at walking pace with smooth input, and dabs a foot for jerky steering', () => {
    const smooth = makePlayer(5);
    const quiet: SimEvent[] = [];
    for (let i = 0; i < 300; i++) ride(smooth, vehicle, DT, { throttle: smooth.speed < 1.5 ? 0.15 : 0.05 }, ground(), quiet);
    expect(quiet).toEqual([]);
    expect(smooth.sway).toBeLessThan(0.3);

    const jerky = makePlayer(5);
    const events: SimEvent[] = [];
    for (let i = 0; i < 12 && events.length === 0; i++) {
      ride(jerky, vehicle, 0.25, { steer: i % 2 ? -1 : 1, throttle: 0.05 }, ground(), events);
    }
    expect(events).toContainEqual({ type: 'footDown' });
    expect(jerky.footDown).toBe(true);
    ride(jerky, vehicle, 3);
    expect(jerky.speed * 3.6).toBeLessThan(3);
    ride(jerky, vehicle, 1, { throttle: 0.3 });
    expect(jerky.footDown).toBe(false);
  });

  it('sways half as fast while looking toward the exit', () => {
    const swayed = (looksToExit: boolean) => {
      const player = makePlayer(5);
      ride(player, vehicle, 1, { throttle: 0.05, frontBrake: 0.05 }, ground({ looksToExit }));
      return player.sway;
    };
    expect(swayed(true)).toBeGreaterThan(0);
    expect(swayed(true)).toBeLessThan(swayed(false) * 0.6);
  });

  it('loses grip only when braking hard in a bend', () => {
    const lost = (steer: number, brake: number, kmh = 30, brakeScale = 1) => {
      const player = makePlayer(kmh);
      ride(player, vehicle, 0.6, { steer, throttle: 0.2 }, ground({ brakeScale }));
      return ride(player, vehicle, 0.5, { steer, brake, frontBrake: brake }, ground({ brakeScale })).some((e) => e.type === 'gripLost');
    };
    expect(lost(0, 1)).toBe(false);
    expect(lost(1, 0)).toBe(false);
    expect(lost(1, 0.4)).toBe(false);
    expect(lost(1, 1)).toBe(true);
    expect(lost(1, 1, 30, 0.8)).toBe(true);
  });

  it('never falls, spins or sticks in 10,000 random runs', () => {
    const holder = { rng: 7 };
    const pick = () => nextRandom(holder);
    const bad: string[] = [];
    for (let run = 0; run < 10_000; run++) {
      const gearbox = vehicle.gears.length > 0 && pick() < 0.5 ? 'manual' : 'auto';
      const conditions = ground({ gearbox, slope: (pick() - 0.5) * 0.2, brakeScale: pick() < 0.3 ? 0.8 : 1 });
      const player = makePlayer(pick() * 50);
      player.gear = 1 + Math.floor(pick() * 3);
      const input = makeInput();
      let worstLean = 0;
      let worstTurn = 0;
      for (let i = 0; i < 120; i++) {
        if (i % 12 === 0) {
          input.steer = pick() * 2 - 1;
          input.throttle = pick() < 0.4 ? 0 : pick();
          input.brake = pick() < 0.7 ? 0 : pick();
          input.frontBrake = pick() < 0.7 ? 0 : pick();
          input.clutch = pick() < 0.7 ? 0 : pick();
        }
        input.gear = gearbox === 'manual' && pick() < 0.02 ? (pick() < 0.5 ? 'up' : 'down') : null;
        stepVehicle(player, input, vehicle, conditions, DT);
        worstLean = Math.max(worstLean, Math.abs(player.lean));
        worstTurn = Math.max(worstTurn, Math.abs((player.speed * Math.tan(player.steer)) / vehicle.wheelbase));
      }
      // Whatever happened, a rider can stop and ride off again.
      ride(player, vehicle, 8, { brake: 1, frontBrake: 1, clutch: 1 }, conditions);
      while (gearbox === 'manual' && player.gear !== 1) {
        ride(player, vehicle, DT, { clutch: 1, brake: 1, gear: player.gear > 1 ? 'down' : 'up' }, conditions);
      }
      for (let i = 0; i < 180; i++) {
        ride(player, vehicle, DT, { throttle: 0.8, clutch: gearbox === 'manual' ? Math.max(0, 1 - i / 90) : 0 }, conditions);
      }
      const sound = [player.x, player.z, player.speed, player.lean, player.sway, player.rpm].every(Number.isFinite);
      if (!sound || worstLean > 0.35 || worstTurn > 3 || player.speed < 1 || player.footDown) {
        bad.push(`run ${run}: lean ${worstLean.toFixed(2)}, turn ${worstTurn.toFixed(2)}, speed ${player.speed.toFixed(2)}`);
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
  }, 120_000);
});

it('a scooter engine sounds between 3,000 and 5,500 with the throttle open', () => {
  const player = makePlayer();
  ride(player, scooter, 2);
  expect(player.rpm).toBeCloseTo(scooter.engine.idleRpm, -1);
  ride(player, scooter, 2, { throttle: 1 });
  expect(player.rpm).toBeGreaterThan(5400);
  expect(player.rpm).toBeLessThanOrEqual(5500);
});

it('the motorcycle pulls away from idle on its clutch', () => {
  const player = makePlayer();
  player.gear = 1;
  const conditions = ground({ gearbox: 'manual' });
  for (let i = 0; i < 300; i++) ride(player, motorcycle, DT, { throttle: 1, clutch: Math.max(0, 1 - i / 90) }, conditions);
  expect(player.stalled).toBe(false);
  expect(player.speed * 3.6).toBeGreaterThan(10);
});
