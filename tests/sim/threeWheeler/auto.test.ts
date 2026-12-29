/** The auto-rickshaw through `stepVehicle`. */
import { describe, expect, it } from 'vitest';
import { nextRandom } from '../../../src/sim/rng.ts';
import type { DriveInput, PlayerState, SimEvent, Vehicle } from '../../../src/sim/types.ts';
import { coachPose } from '../../../src/sim/vehicle/coach.ts';
import { VEHICLES } from '../../../src/sim/vehicle/index.ts';
import { createShift, sampleScript, scriptSeconds, type ShiftChannels } from '../../../src/sim/vehicle/shift.ts';
import { maxSteer } from '../../../src/sim/vehicle/steering.ts';
import { stepVehicle, type VehicleConditions } from '../../../src/sim/vehicle/step.ts';
import { loadedVehicle } from '../../../src/sim/vehicle/threeWheeler.ts';
import { MOST_LIFT, tipLimit } from '../../../src/sim/vehicle/tip.ts';
import { DT, makeInput, makePlayer } from '../vehicle/drive.ts';

const { auto, goodsAuto } = VEHICLES;
const PASSENGERS = 0;

function ground(part: Partial<VehicleConditions> = {}): VehicleConditions {
  return { slope: 0, limit: Infinity, brakeScale: 1, ayMax: auto.ayMax, aim: null, ...part };
}

function seated(kmh: number, load = -1): PlayerState {
  return { ...makePlayer(kmh), load };
}

function drive(player: PlayerState, seconds: number, input: Partial<DriveInput>, vehicle: Vehicle = auto, conditions = ground()): SimEvent[] {
  const events: SimEvent[] = [];
  const given = makeInput(input);
  for (let i = 0; i < Math.round(seconds / DT); i++) stepVehicle(player, given, vehicle, conditions, DT, events);
  return events;
}

const lifts = (events: SimEvent[]): number => events.filter((e) => e.type === 'wheelLift').length;

describe('tipping', () => {
  it('has its chosen limits', () => {
    expect(tipLimit(auto, 0)).toBeCloseTo(6.1, 1);
    expect(tipLimit(loadedVehicle(auto, PASSENGERS), 0)).toBeCloseTo(5.6, 1);
    expect(tipLimit(auto, auto.brake)).toBeCloseTo(4.8, 1);
  });

  it.each([-1, PASSENGERS])('steering alone never lifts a wheel, load %i', (load) => {
    for (const kmh of [10, 20, 30, 40, 52]) {
      const player = seated(kmh, load);
      expect(lifts(drive(player, 4, { steer: 1, throttle: 1 }))).toBe(0);
      expect(player.lift).toBe(0);
    }
  });

  it('lets a careful driver, who slows first, take the bend', () => {
    const player = seated(40, PASSENGERS);
    const events = drive(player, 2, { brake: 0.6 });
    events.push(...drive(player, 3, { steer: 0.8, throttle: 0.2 }));
    expect(lifts(events)).toBe(0);
  });

  it('lifts the inner wheel of a careless one, who brakes hard in the bend', () => {
    for (const side of [1, -1]) {
      const player = seated(40, PASSENGERS);
      drive(player, 1.5, { steer: side, throttle: 1 });
      const events = drive(player, 0.8, { steer: side, brake: 1 });
      expect(lifts(events)).toBe(1);
      expect(Math.sign(player.lift)).toBe(side);
      expect(Math.abs(player.lift)).toBeLessThanOrEqual(MOST_LIFT + 1e-9);
      drive(player, 1, {});
      expect(player.lift).toBe(0);
    }
  });
});

describe('the auto', () => {
  it('turns on a radius of 2.88 m and cuts the rear wheels 0.81 m inside', () => {
    const player = seated(0);
    const radius = auto.wheelbase / Math.sin(auto.deltaLock);
    expect(radius).toBeCloseTo(2.88, 2);
    expect(radius - auto.wheelbase / Math.tan(auto.deltaLock)).toBeCloseTo(0.81, 2);
    expect(maxSteer(auto, player.speed)).toBe(auto.deltaLock);
  });

  it('stops pulling at its top speed', () => {
    const player = seated(0);
    drive(player, 90, { throttle: 1 });
    expect(player.speed * 3.6).toBeLessThanOrEqual(52.7);
    expect(player.speed * 3.6).toBeGreaterThan(45);
  });

  it('is slower away with three passengers', () => {
    const [empty, full] = [-1, PASSENGERS].map((load) => {
      const player = seated(0, load);
      drive(player, 5, { throttle: 1 });
      return player.speed;
    });
    expect(full).toBeLessThan(empty!);
    expect(loadedVehicle(goodsAuto, 0).brake).toBeLessThan(goodsAuto.brake);
  });

  it('squeezes and then twists with the one left hand', () => {
    const { scripts } = auto.gearControl;
    const channels: ShiftChannels = { clutch: 0, gear: 0, accelerator: 1, brake: 0, air: 0 };
    const script = scripts.up!;
    const seen: string[] = [];
    for (let at = 0; at < scriptSeconds(script); at += DT) {
      const t = at / scriptSeconds(script);
      sampleScript(script, t, channels);
      const pose = coachPose({ shift: { ...createShift(), kind: 'up', from: 1, to: 2, t }, gear: 1, throttle: 1, brake: 0 }, auto.gearControl);
      expect(pose.leftHand.on).toBe(pose.part === 'gear' ? 'gear' : 'clutch');
      expect(pose.leftFoot.on).toBe('floor');
      if (pose.leftHand.lit) seen.push(pose.leftHand.on);
    }
    expect([...new Set(seen)]).toEqual(['clutch', 'gear']);
  });

  it.each(['auto', 'manual'] as const)('never gets stuck in 10000 random runs, %s', (gearbox) => {
    const holder = { rng: 7 };
    const next = (): number => nextRandom(holder);
    const conditions = ground({ gearbox });
    for (let run = 0; run < 5000; run++) {
      const player = seated(next() * 52, run % 2 ? PASSENGERS : -1);
      for (let part = 0; part < 4; part++) {
        drive(player, 0.3, {
          steer: next() * 2 - 1, throttle: next() > 0.5 ? next() : 0, brake: next() > 0.7 ? next() : 0,
          clutch: next() > 0.6 ? next() : 0, gear: next() > 0.8 ? (next() > 0.5 ? 'up' : 'down') : null,
        }, auto, conditions);
      }
      expect(Number.isFinite(player.speed + player.x + player.z + player.lift)).toBe(true);
      expect(Math.abs(player.lift)).toBeLessThanOrEqual(MOST_LIFT + 1e-9);
      if (run % 50) continue;
      drive(player, 3, { brake: 1, clutch: 1 }, auto, conditions);
      if (gearbox === 'manual') {
        drive(player, 1, { clutch: 1, gear: 1 }, auto, conditions);
        drive(player, 1, { throttle: 0.6 }, auto, conditions);
      }
      const speed = player.speed;
      drive(player, 3, { throttle: 0.6 }, auto, conditions);
      expect(player.speed).toBeGreaterThan(Math.min(speed, 2));
    }
  }, 60_000);
});
