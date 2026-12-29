/** Keep left in every level, quiet zones, restarts, beats and stars in the running simulation. */
import { describe, expect, test } from 'vitest';
import { judgeStars } from '../../../src/sim/stars.ts';
import type { Rule } from '../../../src/sim/types.ts';
import { run, scene } from './straight.ts';

const GO = { throttle: 0.5 };
const hump = [{ s: 60, length: 3.6, height: 0.1 }];

describe('keep left', () => {
  test('is caught in a level whose data has no rule for it', () => {
    const sim = scene({ t: 1.2, kmh: 20 });
    run(sim, 3, GO);
    expect(sim.world.mistakes).toMatchObject([{ rule: 'rightHalf', result: 'note', text: 'road.keep_left' }]);
  });
});

describe('a quiet zone', () => {
  const quiet = { quiet: [{ piece: 'S', from: 10, to: 200 }] };

  test('holds no hint or mistake, and the edge holds the car', () => {
    const sim = scene({
      level: quiet,
      kmh: 20,
      beats: [{ when: { after: 1 }, do: [{ hint: 'x' }] }],
    });
    const events = run(sim, 8, { throttle: 0.5, steer: -0.5 });
    expect(events.filter((e) => e.type === 'hint' || e.type === 'mistake')).toEqual([]);
    expect(sim.world.edgeHeld).toBe(true);
    expect(sim.world.player.t).toBeGreaterThan(-2.75);
    const right = scene({ level: quiet, t: 1.5, kmh: 20 });
    run(right, 5, GO);
    expect(right.world.mistakes).toEqual([]);
  });
});

describe('restarts', () => {
  const rules: Rule[] = [{ type: 'humpSpeed', approvedBy: 'instructor', then: 'rewind', text: 'x' }];
  const at = (s: number) => ({ piece: 'S', s, t: -1.2, kmh: 25 });

  test('go to the last restart point behind the mistake', () => {
    const sim = scene({ humps: hump, rules, kmh: 30, pass: { restarts: [at(30), at(45), at(80)] } });
    run(sim, 10, (s) => ({ throttle: s.world.player.speed < 30 / 3.6 ? 0.8 : 0 }));
    expect(sim.world.phase).toBe('rewind');
    sim.restart();
    expect(sim.world.player.s).toBeCloseTo(45, 3);
  });

  test('a hump with no approved rule only notes', () => {
    const sim = scene({ humps: hump, rules: [{ type: 'humpSpeed', then: 'rewind', text: 'x' }], kmh: 30 });
    run(sim, 8, (s) => ({ throttle: s.world.player.speed < 30 / 3.6 ? 0.8 : 0 }));
    expect(sim.world.phase).toBe('driving');
    expect(sim.world.mistakes).toMatchObject([{ rule: 'humpSpeed', result: 'note' }]);
  });
});

describe('beats', () => {
  test('a chain waits for the beat before it', () => {
    const sim = scene({
      beats: [
        { when: { look: 'rightMirror' }, do: [{ hint: 'first' }] },
        { when: { signalled: 'right' }, chain: true, do: [{ hint: 'second' }] },
      ],
    });
    expect(run(sim, 1, { indicator: 'right' }).filter((e) => e.type === 'hint')).toEqual([]);
    const hints = run(sim, 1, { look: 'rightMirror' }).filter((e) => e.type === 'hint');
    expect(hints.map((e) => e.text)).toEqual(['first', 'second']);
  });
});

describe('habits and stars', () => {
  const stars = {
    safe: { passes: ['A'], rewinds: 0 },
    careful: [
      { type: 'lookedBefore' as const, looks: ['rightMirror' as const, 'rightShoulder' as const], within: 6 },
      { type: 'speedAtMost' as const, kmh: 15, needs: 'humpSpeed' as const },
    ],
  };
  const judge = (look: boolean) => {
    const sim = scene({ level: { stars } });
    if (look) run(sim, 0.1, { look: 'rightMirror' });
    run(sim, 8, GO);
    return judgeStars(sim.world.level, [
      { pass: 'A', finished: true, rewinds: 0, assisted: false, habits: sim.world.habits },
    ]);
  };

  test('need the mirror look, but neither the unapproved shoulder look nor the hump speed', () => {
    expect(judge(true)).toBe(3);
    expect(judge(false)).toBe(2);
  });

  test('a rewind costs the second star, help the third and second', () => {
    const sim = scene({ level: { stars } });
    const run1 = { pass: 'A', finished: true, rewinds: 1, assisted: false, habits: [true, true] };
    expect(judgeStars(sim.world.level, [run1])).toBe(1);
    expect(judgeStars(sim.world.level, [{ ...run1, rewinds: 0, assisted: true }])).toBe(1);
    expect(judgeStars(sim.world.level, [{ ...run1, finished: false }])).toBe(0);
  });
});
