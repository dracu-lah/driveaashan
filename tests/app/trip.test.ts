import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bendScenes, type Session } from '../../src/app/levelSession.ts';
import { defaultData, type SaveStore } from '../../src/app/save.ts';
import { goOn, keepLegs, legsOf, TRIP } from '../../src/app/trip.ts';
import { verdict } from '../../src/app/verdict.ts';
import type { PassResult } from '../../src/sim/stars.ts';
import type { Level } from '../../src/sim/types.ts';

const level: Level = JSON.parse(readFileSync(new URL(`../../content/levels/${TRIP}.json`, import.meta.url), 'utf8'));
const scenes = bendScenes(undefined, level);
const clean = (pass: string, rewinds = 0): PassResult => ({ pass, finished: true, rewinds, assisted: false, habits: level.stars.careful.map(() => true) });

describe('the whole trip', () => {
  it('goes on from the first leg not yet driven', () => {
    expect(goOn({ trip: [] }, scenes)).toBe(scenes);
    const data = { trip: [clean('leg1')] };
    expect(legsOf(data, level)).toHaveLength(1);
    expect(goOn(data, scenes).map((s) => s.pass)).toEqual(['leg2', 'leg3']);
  });

  it('gives the stars of all three legs to one finished in two sittings', () => {
    const rest = [clean('leg2'), clean('leg3')];
    expect(verdict(goOn({ trip: [clean('leg1')] }, scenes)[0]!.level, rest, false).stars).toBe(3);
    // The rewinds of the first sitting still count.
    expect(verdict(goOn({ trip: [clean('leg1', 2)] }, scenes)[0]!.level, rest, false).stars).toBe(1);
    expect(verdict(level, rest, false).stars).toBe(0);
  });

  it('saves each leg as it ends, with its rewinds, and not the last', () => {
    const data = defaultData();
    let saves = 0;
    const now = { phase: 'ready', sceneIndex: 0, run: { pass: { id: 'leg1' }, world: { phase: 'driving', habits: [true], parked: null, mistakes: [] as { free?: boolean }[] } } };
    const session = Object.assign(now, { step: () => {}, on: () => {} });
    keepLegs(session as unknown as Session, scenes, { data, save: () => ++saves > 0 } as unknown as SaveStore);
    const step = (phase: string, sceneIndex = session.sceneIndex, pass = session.run.pass.id) => {
      Object.assign(session, { phase, sceneIndex });
      session.run.pass.id = pass;
      session.step();
    };
    for (const phase of ['driving', 'freeze', 'freeze', 'card', 'driving', 'done', 'done']) step(phase);
    expect(data.trip).toEqual([{ pass: 'leg1', finished: true, rewinds: 1, assisted: false, habits: [true], parked: null }]);
    expect(saves).toBe(1);
    step('driving', 2, 'leg3');
    step('done');
    expect(data.trip).toHaveLength(1);
    // The wrong road stops the car for its card, and the saved leg is still clean.
    step('driving', 1, 'leg2');
    session.run.world.mistakes.push({ free: true });
    step('freeze');
    step('card');
    step('done');
    expect(data.trip.at(-1)).toMatchObject({ pass: 'leg2', rewinds: 0 });
  });
});
