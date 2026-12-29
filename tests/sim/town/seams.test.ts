/** The places later town tasks fill: each is wired, and does nothing to a drive yet. */
import { bareTown1 } from '../../drive/drivers/town.1.ts';
import { describe, expect, test, vi } from 'vitest';
import * as v from 'valibot';
import { careful } from '../../../src/app/autopilot.ts';
import { ACT_OF_RULE } from '../../../src/sim/cards.ts';
import { createFrame, createRecorder, RECORD_ACTORS } from '../../../src/sim/recorder.ts';
import { createRuleState, stepRule, type RuleContext, type Verdict } from '../../../src/sim/rules/index.ts';
import type { Level, ParamRule, ParamRuleType, RuleState } from '../../../src/sim/types.ts';
import { createSim } from '../../../src/sim/world.ts';
import { LevelSchema } from '../../../tools/content/schema.ts';
import { config } from '../../drive/scene.ts';

// Stands in for the off-road rule: any distance below zero is "on another arm".
vi.mock('../../../src/sim/rules/town/wrongArm.ts', () => ({
  wrongArmRules: (rule: ParamRule, _state: RuleState, _context: RuleContext, _span: unknown, verdict: Verdict) => {
    if (rule.type !== 'wrongArm' || (rule.distance ?? 0) >= 0) return;
    verdict.broken = true;
    verdict.free = true;
  },
}));

const RULES = [
  'madeThemBrake', 'junctionSpeed', 'ranLine', 'stoppedOnCrossing', 'overtookWrong', 'outOfLane', 'turnSignal', 'spedUpWhilePassed',
  'highBeamAtOthers', 'wrongArm',
] satisfies ParamRuleType[];

const { level, roads } = bareTown1();
const [first] = level.passes;

/** town.1 with everything the town rules add. */
function filled(): Level {
  const full = structuredClone(level);
  const pass = full.passes[0]!;
  const station = { ...pass.path[0]!, s: 20 };
  Object.assign(pass, {
    tracks: { side: pass.path },
    lines: [{ id: 'stop', at: station, kind: 'signal', clear: station, lamp: 'main', check: 2 }],
    lamps: [{ id: 'main', kind: 'signal', first: 'red', change: { ...station, s: 60 }, steps: [{ state: 'green', seconds: 10 }], at: station }],
    next: { left: pass.id },
    mayOvertake: { ...pass.path[0]!, from: 10, to: 20 },
  });
  pass.variants[0]!.light = 'night';
  pass.variants[0]!.actors.push({
    id: 'train', type: 'train', heading: 'same', after: 'stopAndWait', track: 'side', order: 'yields', holdAt: station, lamp: 'main', beam: 'none',
  });
  full.rules.push(...RULES.map((type) => ({ type, then: 'note' as const, text: 'town.kerb', line: 'stop', band: [-1, 0] as [number, number] })));
  return full;
}

const start = (from: Level, beam?: 'high') => {
  const variant = from.passes[0]!.variants[0]!;
  const sim = createSim(config({ levelId: 'town.1', pass: from.passes[0]!.id, variant: variant.id }), from, roads);
  if (beam) sim.step({ ...careful(sim), beam });
  return sim;
};

describe('the seams of the town chapter', () => {
  test('a level file may hold every new field and rule', () => {
    expect(v.safeParse(LevelSchema, filled()).issues).toBeUndefined();
    for (const type of RULES) expect(ACT_OF_RULE[type], type).toBeDefined();
  });

  test('a pass with them loads, at night, with its lamps standing and no mistake', () => {
    const sim = start(filled());
    for (let i = 0; i < 120; i++) sim.step(careful(sim));
    expect(sim.world.light).toBe('night');
    expect(sim.world.lamps).toEqual([{ id: 'main', kind: 'signal', state: 'red', since: -1 }]);
    expect(Object.keys(sim.town.tracks.paths)).toEqual(['side']);
    expect(sim.world.actors.map((a) => a.type)).toContain('train');
    expect(sim.world.mistakes.map((m) => m.rule)).not.toEqual(expect.arrayContaining(RULES));
  });

  test('a town rule that finds nothing is no mistake', () => {
    for (const type of RULES) expect(stepRule({ type, then: 'rewind', text: 'x' }, createRuleState(), { vehicle: { family: 'car' }, actors: new Map() } as unknown as RuleContext), type).toBeNull();
  });

  test('the beam starts on dip, and the recorder keeps it, the lamps and 8 road users', () => {
    const sim = start(filled());
    expect(sim.world.player.beam).toBe('dip');
    const recorder = createRecorder();
    const input = { ...careful(sim), beam: 'high' as const };
    sim.step(input);
    recorder.push(sim.world, input);
    const frame = recorder.read(0, createFrame());
    expect(frame.input.beam).toBe('high');
    expect(frame.player.beam).toBe('high');
    expect(frame.lamps.slice(0, frame.lampCount)).toEqual([{ state: 'red', since: -1 }]);
    expect(frame.actors).toHaveLength(RECORD_ACTORS);
    expect(RECORD_ACTORS).toBe(8);
    sim.restart();
    expect(sim.world.player.beam).toBe('dip');
  });

  test('a free mistake rewinds and costs nothing', () => {
    const lost: Level = { ...level, rules: [{ type: 'wrongArm', distance: -1, then: 'rewind', text: 'town.kerb' }] };
    const sim = createSim(config({ levelId: 'town.1', pass: first!.id, variant: first!.variants[0]!.id }), lost, roads);
    for (let i = 0; i < 120 && sim.world.phase === 'driving'; i++) sim.step(careful(sim));
    expect(sim.world.phase).toBe('rewind');
    expect(sim.world.mistakes.map((m) => [m.rule, m.free])).toEqual([['wrongArm', true]]);
    expect(sim.world.rewinds).toBe(0);
  });
});
