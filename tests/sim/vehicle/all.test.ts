/** Every vehicle in the whole simulation, with any input. */
import { describe, expect, it } from 'vitest';
import { nextRandom, seedRng } from '../../../src/sim/rng.ts';
import type { DriveInput, Gearbox, PlayerState } from '../../../src/sim/types.ts';
import { FAMILY_STEPS } from '../../../src/sim/vehicle/family.ts';
import { VEHICLES } from '../../../src/sim/vehicle/index.ts';
import { input } from '../../drive/scene.ts';
import { run, scene } from '../rules/straight.ts';

const GEARBOXES: Gearbox[] = ['auto', 'choose', 'manual'];
const GEARS = [1, 2, 3, 'up', 'down', 'N', 'D', 'R', 'P'] as const;

function broken(player: PlayerState): string[] {
  return Object.entries(player)
    .filter(([, value]) => typeof value === 'number' && !Number.isFinite(value))
    .map(([key]) => key);
}

function randomInput(rng: { rng: number }, into: DriveInput): void {
  into.steer = nextRandom(rng) * 2 - 1;
  into.throttle = nextRandom(rng);
  into.brake = nextRandom(rng) < 0.2 ? nextRandom(rng) : 0;
  into.clutch = nextRandom(rng) < 0.2 ? 1 : 0;
  into.handbrake = nextRandom(rng) < 0.05;
}

describe.each(Object.keys(VEHICLES))('%s', (vehicle) => {
  it.each(GEARBOXES)('drives 30 s of random input, %s, and can still move off', (gearbox) => {
    const sim = scene({ kmh: 20, width: 9, level: { defaults: { ...scene().world.level.defaults, vehicle } } }, { vehicle, gearbox });
    const rng = { rng: 0 };
    seedRng(rng, 5);
    const drive = input();
    for (let i = 0; i < 1800; i++) {
      if (i % 30 === 0) randomInput(rng, drive);
      drive.gear = i % 90 === 45 ? GEARS[Math.floor(nextRandom(rng) * GEARS.length)] : null;
      if (sim.world.phase !== 'driving') sim.restart();
      sim.step(drive);
      expect(broken(sim.world.player), `step ${i}`).toEqual([]);
    }
    sim.restart();
    run(sim, 3, { brake: 1 });
    // Manual: clutch down, first gear, then let it up with some accelerator.
    run(sim, 1, { clutch: 1, brake: 1, gear: 'D' });
    for (let i = 0; i < 300; i++) {
      sim.step(input({ throttle: 0.6, clutch: Math.max(0, 1 - i / 90), gear: i === 0 ? 'D' : i === 1 ? 1 : null }));
    }
    expect(broken(sim.world.player)).toEqual([]);
    expect(sim.world.player.speed).toBeGreaterThan(1);
  });
});

it('lets a family change what the drive gets, and not what the player gave', () => {
  const { before } = FAMILY_STEPS.car;
  FAMILY_STEPS.car.before = (step) => {
    step.input.throttle = 0;
    step.conditions.brakeScale = 0;
  };
  try {
    const sim = scene();
    const drive = input({ throttle: 1 });
    sim.step(drive);
    expect([sim.world.player.throttle, sim.world.player.speed, drive.throttle]).toEqual([0, 0, 1]);
  } finally {
    FAMILY_STEPS.car.before = before;
  }
});

it('tells the step what each axle stands on', () => {
  const { before } = FAMILY_STEPS.car;
  const seen: string[] = [];
  FAMILY_STEPS.car.before = (step) => {
    const { front, rear } = step.conditions.ground!;
    seen.push(`${rear},${front}`);
  };
  const under = (part: Parameters<typeof scene>[0]): string => {
    const sim = scene(part);
    sim.step(input());
    return seen.pop()!;
  };
  const patches = [{ piece: 'S', from: 21, to: 30, ground: 'gravel' as const }];
  try {
    expect(under({})).toBe('paved,paved');
    // The rear axle is at station 20, the front one past 21.
    expect(under({ level: { patches } })).toBe('paved,gravel');
    expect(under({ t: -4 })).toBe('soft,soft');
    const variants = [{ id: 'v', weight: 1, weather: 'rain' as const, actors: [] }];
    expect(under({ pass: { variants } })).toBe('wet,wet');
    expect(under({ level: { patches }, pass: { variants } })).toBe('wet,gravel');
  } finally {
    FAMILY_STEPS.car.before = before;
  }
});
