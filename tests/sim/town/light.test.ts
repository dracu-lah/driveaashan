/** What the lights of a night pass show, and what that does to the drive. */
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { careful, pedals } from '../../../src/app/autopilot.ts';
import { frontReach } from '../../../src/sim/vehicle/shape.ts';
import { BEAM, DAZZLED } from '../../../src/sim/town/light.ts';
import type { ActorSpec, Blocker, Level, Road } from '../../../src/sim/types.ts';
import { createSim, type Sim } from '../../../src/sim/world.ts';
import { bareTown1 } from '../../drive/drivers/town.1.ts';
import { config } from '../../drive/scene.ts';

const read = <T>(name: string): T => JSON.parse(readFileSync(new URL(`../../../roads/${name}.json`, import.meta.url), 'utf8')) as T;

/** On the long straight of the night road. */
const START = 205;
/** Where the road user waits, on the straight. */
const THERE = 295;

const cycle: ActorSpec = {
  id: 'cycle', type: 'cycle', heading: 'same', t: -1.2, parkedAt: { piece: 'town-n-road', s: THERE }, after: 'stopAndWait', beam: 'none',
};
const car: ActorSpec = {
  id: 'car', type: 'car', heading: 'oncoming', t: -0.75, parkedAt: { piece: 'town-n-road', s: THERE }, after: 'stopAndWait',
};

/** town.1's numbers on the night road, with one road user waiting on it. */
function night(actor: ActorSpec, light: 'night' | 'day' = 'night'): Sim {
  const level: Level = structuredClone(bareTown1().level);
  const pass = level.passes[0]!;
  Object.assign(level, {
    roads: ['town-n-road'], boxes: [], blockers: read<{ blockers: Blocker[] }>('town-n-road-street').blockers,
  });
  level.rules.push({ type: 'highBeamAtOthers', then: 'note', text: 'town.kerb' });
  Object.assign(pass, {
    path: [{ piece: 'town-n-road' }],
    start: { piece: 'town-n-road', s: START, t: -0.75, kmh: 20 },
    restart: { piece: 'town-n-road', s: START, t: -0.75, kmh: 20 },
    end: { piece: 'town-n-road', s: 340 },
    variants: [{ id: 'dark', weight: 1, ...(light === 'night' && { light }), actors: [actor] }],
  });
  return createSim(config({ levelId: 'town.1', pass: pass.id, variant: 'dark' }), level, { 'town-n-road': read<Road>('town-n-road') });
}

/** Metres from the eye to the road user, along this straight. */
const gap = (sim: Sim) => THERE - sim.world.player.s - sim.world.vehicle.eye.ahead;

function drive(sim: Sim, seconds: number, each: () => void = () => {}, beam?: 'high'): void {
  if (beam) sim.step({ ...careful(sim), beam });
  for (let i = 0; i < seconds * 60; i++) {
    sim.step(careful(sim));
    each();
  }
}

describe('night', () => {
  test('a cycle without lights is not seen beyond the beam, and vSafe stops before it', () => {
    const sim = night(cycle);
    const { sight, actors, vehicle, player } = sim.world;
    let first = -1;
    let fastest = 0;
    // A driver at vSafe who brakes, after the delay vSafe allows, the moment the cycle shows.
    for (let i = 0; i < 60 * 60 && !(first > 0 && player.speed < 0.05); i++) {
      if (actors[0]!.visible && first < 0) first = gap(sim);
      if (gap(sim) > BEAM.dip + 1) expect(actors[0]!.visible).toBe(false);
      expect(sight.distance).toBeLessThanOrEqual(BEAM.dip + vehicle.eye.ahead - frontReach(vehicle) + 0.01);
      if (first < 0) fastest = Math.max(fastest, player.speed);
      const late = first > 0 && first - gap(sim) > fastest * 1.5;
      sim.step(late ? { ...careful(sim), throttle: 0, brake: 0.5 } : { ...careful(sim), ...pedals(player.speed, sight.vSafe) });
    }
    expect(first).toBeGreaterThan(BEAM.dip - 2);
    expect(sim.world.mistakes.map((m) => m.rule)).not.toContain('contact');
    expect(gap(sim)).toBeGreaterThan(frontReach(vehicle));
  });

  test('high beam shows it sooner and allows more speed', () => {
    const dip = night(cycle), high = night(cycle);
    drive(dip, 1);
    drive(high, 1, undefined, 'high');
    expect(high.world.sight.distance).toBeGreaterThan(dip.world.sight.distance + 40);
    expect(high.world.sight.vSafe).toBeGreaterThan(dip.world.sight.vSafe);
  });

  test('by day the same cycle is seen from the start', () => {
    const sim = night(cycle, 'day');
    drive(sim, 1);
    expect(sim.world.actors[0]!.visible).toBe(true);
    expect(sim.world.sight.distance).toBeGreaterThan(BEAM.high);
  });

  test('a high beam that faces the driver cuts the reach until it has passed', () => {
    const sim = night({ ...car, beam: 'high' });
    const reach = () => sim.world.sight.distance + frontReach(sim.world.vehicle) - sim.world.vehicle.eye.ahead;
    drive(sim, 1);
    expect(reach()).toBeCloseTo(BEAM.dip, 0);
    let dazzled = false;
    for (let i = 0; i < 60 * 40 && !dazzled; i++) {
      sim.step(careful(sim));
      dazzled = reach() < DAZZLED + 0.5;
    }
    expect(dazzled).toBe(true);
    expect(gap(sim)).toBeLessThanOrEqual(61);
  });

  test('high beam with an oncoming car in view is noted after two seconds, dip is not', () => {
    const high = night(car), dip = night(car);
    drive(high, 6, undefined, 'high');
    drive(dip, 6);
    expect(high.world.mistakes.map((m) => m.rule)).toContain('highBeamAtOthers');
    expect(dip.world.mistakes.map((m) => m.rule)).not.toContain('highBeamAtOthers');
  });
});
