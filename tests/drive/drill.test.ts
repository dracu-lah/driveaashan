import { describe, expect, test } from 'vitest';
import type { VehicleId } from '../../src/sim/types.ts';
import { DRILL_LINES } from '../../src/sim/drill.ts';
import { checkLevel } from '../../tools/content/check.ts';
import { checkText, readTexts } from '../../tools/text/check.ts';
import { drive } from './drivers/drill.ts';
import { loadLevel } from './scene.ts';

const DRILLS = ['clutch-1', 'clutch-2', 'clutch-3', 'clutch-4', 'clutch-5'];

test('the drill files pass the level checks and every word has both languages', () => {
  for (const id of DRILLS) expect(checkLevel(`content/levels/${id}.json`, loadLevel(id).level)).toEqual([]);
  expect(checkText(readTexts().texts, { used: [...DRILL_LINES], hints: [] })).toEqual([]);
});

describe.each(['small', 'larger'] as VehicleId[])('the %s car', (vehicle) => {
  const passes = DRILLS.flatMap((id) => loadLevel(id).level.passes.map((p) => ({ id, pass: p.id })));

  test.each(passes)('a good driver passes $id $pass', ({ id, pass }) => {
    const { state, lines } = drive(id, pass, vehicle);
    expect(state).toMatchObject({ done: true, good: true, stalls: 0 });
    expect(state.rolledCm).toBeLessThan(30);
    expect(lines).toEqual([id === 'clutch-1' ? 'drill.bite_found' : 'drill.good']);
  });

  test.each(['clutch-1', 'clutch-2', 'clutch-4'])('letting the clutch up too fast stalls in %s', (id) => {
    const { state, lines } = drive(id, 'A', vehicle, 'tooFast');
    expect(state.stalls).toBeGreaterThan(0);
    expect(lines).toContain('drill.stalled');
  });

  test.each(['clutch-2', 'clutch-4'])('staying on half clutch is told in %s', (id) => {
    expect(drive(id, 'A', vehicle, 'tooSlow').lines).toContain('drill.riding');
  });

  test('a hill start without the handbrake rolls back and is told why', () => {
    const { state, lines } = drive('clutch-5', 'A', vehicle, 'noHandbrake');
    expect(state.rolledCm).toBeGreaterThanOrEqual(30);
    expect(lines).toContain('drill.early_handbrake');
  });

  test('the handbrake in the foot brake start is named', () => {
    const { state, lines } = drive('clutch-5', 'B', vehicle, 'usesHandbrake');
    expect(lines).toContain('drill.foot_only');
    expect(state.good).toBe(false);
  });
});
