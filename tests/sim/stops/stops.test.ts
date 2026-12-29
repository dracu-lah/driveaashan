/** People at a stop. */
import { describe, expect, it } from 'vitest';
import type { RuleContext, Span, Verdict } from '../../../src/sim/rules/index.ts';
import { stepStopRule } from '../../../src/sim/rules/stops.ts';
import { REACH, doorOf, KERB } from '../../../src/sim/stops.ts';
import type { ActorSpec, ParamRule, VehicleId } from '../../../src/sim/types.ts';
import { VEHICLES } from '../../../src/sim/vehicle/index.ts';
import { run, scene } from '../rules/straight.ts';

const WIDTH = 5.5;
const START = 20;

/** Standing with the left side `gap` m from the edge, someone waiting beside the step. */
function stop(vehicle: VehicleId, after: 'board' | 'alight', { gap = 0.2, along = 0, kmh = 0 } = {}) {
  const car = VEHICLES[vehicle];
  const s = START + doorOf(car).ahead + along;
  const person: ActorSpec = { id: 'p', type: 'walker', heading: 'same', side: 'left', parkedAt: { piece: 'S', s }, after };
  const t = -WIDTH / 2 + gap + car.width / 2;
  const sim = scene({ width: WIDTH, actors: [person], t, s: START, kmh }, { vehicle, gearbox: 'auto' });
  return { sim, person: () => sim.world.actors[0]! };
}

const boarded = (events: { type: string }[]) => events.filter((e) => e.type === 'board').length;
const holding = { brake: 1 };
const open = (sim: ReturnType<typeof stop>['sim']) => run(sim, 0.1, { ...holding, door: 'open' });

describe.each(['auto', 'bus'] as const)('%s', (vehicle) => {
  it('takes on someone who waits beside the step', () => {
    const { sim, person } = stop(vehicle, 'board');
    if (vehicle === 'bus') open(sim);
    expect(boarded(run(sim, 8, holding))).toBe(1);
    expect(person().visible).toBe(false);
    expect(boarded(run(sim, 3, holding))).toBe(0);
  });

  it('lets someone down', () => {
    const { sim, person } = stop(vehicle, 'alight');
    expect(run(sim, 0.5, holding).some((e) => e.type === 'alight')).toBe(false);
    if (vehicle === 'bus') open(sim);
    const events = run(sim, 8, holding);
    expect(events.filter((e) => e.type === 'alight')).toHaveLength(1);
    expect(person().visible).toBe(true);
    expect(person().t).toBeLessThan(-WIDTH / 2 - KERB);
  });
});

it('a bus takes nobody with its door shut', () => {
  const { sim, person } = stop('bus', 'board');
  const at = run(sim, 8, holding);
  expect(boarded(at)).toBe(0);
  expect(person().t).toBeCloseTo(-WIDTH / 2 - KERB);
});

it.each(['auto', 'bus'] as const)('nobody boards a moving %s, and they are not touched', (vehicle) => {
  const { sim } = stop(vehicle, 'board', { kmh: 3, along: 4 });
  const events = run(sim, 8, (s) => ({ throttle: s.world.player.speed < 0.8 ? 0.3 : 0, door: 'open' }));
  expect(boarded(events)).toBe(0);
  expect(events.some((e) => e.type === 'contact')).toBe(false);
});

it('someone walking to the step goes back when the vehicle moves off', () => {
  const { sim, person } = stop('auto', 'board', { gap: 1.5 });
  run(sim, 1.3, holding);
  expect(person().t).toBeGreaterThan(-WIDTH / 2 - KERB);
  const events = run(sim, 4, { throttle: 0.6 });
  expect(boarded(events)).toBe(0);
  expect(person().t).toBeCloseTo(-WIDTH / 2 - KERB);
});

it('driving over the kerb where someone stands never touches them', () => {
  const { sim } = stop('bus', 'board', { along: 8 });
  const events = run(sim, 10, (s) => ({ throttle: 0.5, steer: s.world.player.t > -2.6 ? -0.4 : 0 }));
  expect(events.some((e) => e.type === 'contact')).toBe(false);
});

it('waves at a vehicle on its way, and nobody waits for one that takes no passengers', () => {
  const coming = stop('auto', 'board', { along: 20, kmh: 10 });
  run(coming.sim, 0.2);
  expect(coming.person().waving).toBe(true);
  const lorry = stop('lorry', 'board');
  run(lorry.sim, 0.1, { ...holding, door: 'open' });
  expect(boarded(run(lorry.sim, 6, holding))).toBe(0);
});

it('does not walk farther than its reach', () => {
  const { sim } = stop('auto', 'board', { gap: REACH + 0.2 });
  expect(boarded(run(sim, 8, holding))).toBe(0);
});

function verdictOf(type: 'doorOpenMoving' | 'stopTooFar', part: Partial<RuleContext>, span?: Span): boolean {
  const verdict: Verdict = { broken: false, result: 'note', text: '' };
  const context = {
    time: 1, dt: 1 / 60, speed: 0, stopped: true, u: 0, front: 7, rear: 3, t: 0, halfWidth: 1.25, roadLeft: 2.75,
    wheelbase: 5, heading: 0, roadHeading: 0, player: { door: 'open' }, ...part,
  } as unknown as RuleContext;
  const rule: ParamRule = { type, then: 'note', text: 'x' };
  stepStopRule(rule, { timer: 0, since: -1, mark: 0, fired: false }, context, span, verdict);
  return verdict.broken;
}

it('the door rule fires just over 1 km/h and not just under', () => {
  expect(verdictOf('doorOpenMoving', { speed: 0.99 / 3.6 })).toBe(false);
  expect(verdictOf('doorOpenMoving', { speed: 1.01 / 3.6 })).toBe(true);
  expect(verdictOf('doorOpenMoving', { speed: 5, player: { door: 'closed' } as RuleContext['player'] })).toBe(false);
});

it('the distance rule fires just over 0.5 m and not just under', () => {
  const at = (gap: number) => -2.75 + 1.25 + gap;
  expect(verdictOf('stopTooFar', { t: at(0.49) })).toBe(false);
  expect(verdictOf('stopTooFar', { t: at(0.51) })).toBe(true);
  expect(verdictOf('stopTooFar', { t: at(2), stopped: false })).toBe(false);
  expect(verdictOf('stopTooFar', { t: at(2), player: { door: 'closed' } as RuleContext['player'] })).toBe(false);
  expect(verdictOf('stopTooFar', { t: at(2), u: 100 }, { from: 0, to: 20 })).toBe(false);
  expect(verdictOf('stopTooFar', { t: at(2), player: { door: 'closed' } as RuleContext['player'] }, { from: 0, to: 20 })).toBe(true);
});
