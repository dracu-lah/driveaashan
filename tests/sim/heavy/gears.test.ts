/** A lorry or bus with gears: the low gear on a slope, creeping on the flat, and the gear prompts. */
import { describe, expect, it } from 'vitest';
import { gearAdvice, stepLabour } from '../../../src/sim/vehicle/shift.ts';
import { VEHICLES } from '../../../src/sim/vehicle/index.ts';
import { stepVehicle } from '../../../src/sim/vehicle/step.ts';
import { input, sim } from '../../drive/scene.ts';
import { DT, makeInput, makePlayer } from '../vehicle/drive.ts';

const { bus, lorry } = VEHICLES;
const CAR = VEHICLES.small;

/** Down the long hill of lorry.3 with "hold" pressed, changing to `gear` on the way if one is given. */
function descend(gear: number) {
  const run = sim({ levelId: 'lorry.3', pass: 'B', variant: 'clear', vehicle: 'lorry', gearbox: 'manual' });
  for (let step = 0; step < 3600 && run.world.phase === 'driving' && run.progress.u < 200; step++) {
    const change = step < 60;
    run.step(input({ holdSpeed: true, clutch: change ? 1 : 0, gear: change && step === 30 ? gear : null }));
  }
  return run.world;
}

describe('the exhaust brake with gears', () => {
  it('is not enough in a high gear, and the card says to change down', () => {
    const world = descend(5);
    expect(world.player.gear).toBe(5);
    expect(world.mistakes.map((m) => m.text)).toContain('lorry.hold_gear');
  });

  it('carries the lorry down once the driver has changed to third', () => {
    const world = descend(3);
    expect(world.player.gear).toBe(3);
    expect(world.mistakes).toEqual([]);
  });

  it('asks for a lower gear while held in a high one', () => {
    const player = { ...makePlayer(22), gear: 5, holdSpeed: true };
    expect(gearAdvice(player, lorry)).toBe('bus.high_gear');
    expect(gearAdvice({ ...player, gear: 3 }, lorry)).toBeNull();
  });
});

describe('gear prompts', () => {
  it('asks a diesel to change up before it is flat out in first', () => {
    expect(gearAdvice({ ...makePlayer(15), gear: 1 }, bus)).toBe('gears.shiftUp');
  });

  it('calls a car gear too high only once the engine has laboured a while', () => {
    const player = { ...makePlayer(8), gear: 2, throttle: 0.5 };
    stepLabour(player, CAR, 0.5);
    expect(gearAdvice(player, CAR)).toBeNull();
    stepLabour(player, CAR, 0.6);
    expect(gearAdvice(player, CAR)).toBe('gears.tooHigh');
  });

  it('says nothing about second at town speed', () => {
    const player = { ...makePlayer(14), gear: 2, throttle: 0.5 };
    stepLabour(player, CAR, 5);
    expect(gearAdvice(player, CAR)).toBeNull();
  });
});

it.each([bus, lorry])('$id creeps in first on the flat as the clutch comes up', (vehicle) => {
  const player = { ...makePlayer(0), load: -1, air: 8, gear: 1, rpm: vehicle.engine.idleRpm };
  const conditions = { slope: 0, limit: Infinity, brakeScale: 1, ayMax: vehicle.ayMax, aim: null, gearbox: 'manual' as const };
  for (let step = 0; step < 6 / DT; step++) {
    stepVehicle(player, makeInput({ clutch: Math.max(0, 1 - (step * DT) / 3) }), vehicle, conditions, DT, []);
  }
  expect(player.stalled).toBe(false);
  expect(player.speed * 3.6).toBeGreaterThan(2);
});

describe('doing what the hint says: third gear and Hold', () => {
  it.each([
    ['lorry.3', 'A', 'lorry'],
    ['lorry.3', 'B', 'lorry'],
    ['bus.4', 'B', 'bus'],
  ] as const)('%s %s passes with nothing else touched', (levelId, pass, vehicle) => {
    const run = sim({ levelId, pass, variant: 'clear', vehicle, gearbox: 'manual' });
    for (let step = 0; step < 36000 && run.world.phase === 'driving'; step++) {
      run.step(input({ holdSpeed: true, clutch: step < 60 ? 1 : 0, gear: step === 30 ? 3 : null }));
    }
    expect([run.world.phase, run.world.mistakes]).toEqual(['done', []]);
  });
});

it('says to change up when first gear is held past moving off', () => {
  expect(gearAdvice({ ...makePlayer(18), gear: 1, throttle: 0.5 }, CAR)).toBe('gears.shiftUp');
  expect(gearAdvice({ ...makePlayer(12), gear: 1, throttle: 0.5 }, CAR)).toBeNull();
});
