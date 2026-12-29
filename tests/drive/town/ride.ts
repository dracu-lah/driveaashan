/**
 * A town level on two and three wheels, each with the gearbox it starts with:
 * the careful driver finishes clean, and the likely mistakes get their cards.
 */
import { describe, expect, test } from 'vitest';
import { careful } from '../../../src/app/autopilot.ts';
import { judgeStars, type PassResult } from '../../../src/sim/stars.ts';
import type { Gearbox, VehicleId } from '../../../src/sim/types.ts';
import { frontReach } from '../../../src/sim/vehicle/shape.ts';
import { DT, type Sim } from '../../../src/sim/world.ts';
import { play, type Driver } from '../drivers.ts';
import { withGears } from '../gears.ts';
import { input, loadLevel, sim } from '../scene.ts';

export const RIDES: [VehicleId, Gearbox][] = [['scooter', 'auto'], ['motorcycle', 'manual'], ['auto', 'manual']];

/** Any driver with this vehicle's gears, and both brakes of a two-wheeler together. */
const ridden = (driver: Driver): Driver => (s) => {
  const drive = driver(s);
  const both = s.world.vehicle.family === 'twoWheeler' ? { ...drive, frontBrake: drive.brake } : drive;
  return withGears(s, both);
};

export interface Seen {
  phase: string;
  texts: string[];
  habits: boolean[];
  rewinds: number;
  longest: number;
}

export function drive(levelId: string, [vehicle, gearbox]: [VehicleId, Gearbox], pass: string, variant: string, driver: Driver = careful): Seen {
  const scene = sim({ levelId, pass, variant, vehicle, gearbox, pathHelp: 'full' });
  let stoodFor = 0;
  let longest = 0;
  play(scene, ridden(driver), 200, ({ world }) => {
    stoodFor = Math.abs(world.player.speed) < 0.1 ? stoodFor + DT : 0;
    longest = Math.max(longest, stoodFor);
  });
  const { phase, mistakes, habits, rewinds } = scene.world;
  return { phase, texts: mistakes.map((m) => m.text), habits, rewinds, longest };
}

/** Holds Go, whatever is there. */
export const go: Driver = () => input({ throttle: 1 });
/** Keeps to `kmh`, never stops or looks. */
export const rolling = (kmh: number): Driver => (s) =>
  input({
    throttle: s.world.player.speed < (kmh - 0.5) / 3.6 ? 0.6 : 0,
    brake: s.world.player.speed > (kmh + 0.5) / 3.6 ? 0.4 : 0,
  });

/** Stops with the front near `u`, then, once `now` says, pulls on at `kmh` without looking. */
export function impatient(u: number, now: (s: Sim) => boolean, kmh = 10, steer = 0): Driver {
  let stopped = false;
  let going = false;
  let since = Infinity;
  return (s) => {
    const gap = u - s.progress.u - frontReach(s.world.vehicle);
    const speed = s.world.player.speed;
    stopped ||= gap < 1 && speed < 0.05;
    if (stopped) since = Math.min(since, s.world.time);
    going ||= s.world.time - since > 0.9 && now(s);
    const want = going ? kmh / 3.6 : stopped || gap < 0.4 ? 0 : Math.min(15 / 3.6, Math.sqrt(2 * (gap - 0.3)));
    const pedal = want <= speed - 0.1 || want === 0 ? { brake: 0.6 } : { throttle: Math.min(1, want - speed) };
    return input({ ...pedal, steer: going && s.world.player.t > -1.5 ? steer : 0 });
  };
}

export const actor = (s: Sim, id: string) => s.world.actors.find((a) => a.id === id)!;

export type Caught = [name: string, pass: string, variant: string, driver: () => Driver, text: string];

export function rides(levelId: string, caught: Caught[], { goStops = true } = {}): void {
  const { level } = loadLevel(levelId);
  const scenes = level.passes.flatMap((p) => p.variants.map((v) => [p.id, v.id] as const));

  test(`${levelId} is open to two and three wheels`, () => {
    expect(level.vehicles).toEqual(expect.arrayContaining(RIDES.map(([vehicle]) => vehicle)));
  });

  describe.each(RIDES)(`${levelId}, %s %s`, (vehicle, gearbox) => {
    const ride: [VehicleId, Gearbox] = [vehicle, gearbox];

    test.each(scenes)('pass %s, %s: the careful driver finishes clean', (pass, variant) => {
      const { phase, texts, longest } = drive(levelId, ride, pass, variant);
      expect({ phase, texts }).toEqual({ phase: 'done', texts: [] });
      expect(longest).toBeLessThan(40);
    });

    test('three careful passes earn three stars', () => {
      const runs: PassResult[] = level.passes.map((p) => {
        const { habits, rewinds, phase } = drive(levelId, ride, p.id, p.variants[0]!.id);
        return { pass: p.id, finished: phase === 'done', rewinds, habits, assisted: false };
      });
      expect(judgeStars(level, runs)).toBe(3);
    });

    test.runIf(goStops)('holding Go is stopped or noted', () => {
      for (const [pass, variant] of scenes) expect(drive(levelId, ride, pass, variant, go).texts).not.toEqual([]);
    });

    test.each(caught)('%s', (_, pass, variant, driver, text) => {
      const seen = drive(levelId, ride, pass, variant, driver());
      expect(seen.texts, `${seen.phase} ${seen.texts.join()}`).toContain(text);
    });
  });
}
