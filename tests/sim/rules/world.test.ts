import { describe, expect, test } from 'vitest';
import { createFrame, createRecorder, RECORD_STEPS } from '../../../src/sim/recorder.ts';
import type { DriveInput, SimEvent } from '../../../src/sim/types.ts';
import { pickVariant } from '../../../src/sim/world.ts';
import { careful, play } from '../../drive/drivers.ts';
import { input, level, sim } from '../../drive/scene.ts';

const scene = { pass: 'B', variant: 'reply-car' };

describe('recording', () => {
  test('the recorded inputs replay the run exactly', () => {
    const recorder = createRecorder();
    const shared = input();
    const first = sim(scene);
    for (let i = 0; i < 1500; i++) {
      // One object rewritten each step, as the input module does.
      Object.assign(shared, careful(first), { steer: Math.sin(i / 50) * 0.3 });
      first.step(shared);
      recorder.push(first.world, shared);
    }
    const second = sim(scene);
    const frame = createFrame();
    for (let i = 0; i < recorder.length; i++) {
      recorder.read(i, frame);
      second.step(frame.input);
      expect([second.world.player.x, second.world.player.z, second.world.actors[0].x]).toEqual([
        frame.player.x,
        frame.player.z,
        frame.actors[0].x,
      ]);
    }
    expect(second.world.player).toEqual(first.world.player);
  });

  test('keeps the last 30 s only, with every input field', () => {
    const recorder = createRecorder();
    const run = sim(scene);
    const sent: DriveInput = input({ gear: 'N', look: 'roadMirror', horn: true, indicator: 'left', frontBrake: 0.5, clutch: 0.25, holdSpeed: true, door: 'open' });
    for (let i = 0; i < RECORD_STEPS + 10; i++) {
      run.step(input());
      recorder.push(run.world, sent);
    }
    const frame = recorder.read(0, createFrame());
    expect(recorder.length).toBe(RECORD_STEPS);
    expect(frame.time).toBeCloseTo(11 / 60, 9);
    expect(frame.input).toEqual(sent);
    expect(recorder.read(RECORD_STEPS - 1, frame).player.rpm).toBe(run.world.player.rpm);
    recorder.clear();
    expect(recorder.length).toBe(0);
  });
});

describe('a scene', () => {
  test('fires each beat once, sends the car past and ends', () => {
    const hints: string[] = [];
    const run = play(sim({ pass: 'A', variant: 'guided-car' }), careful, 120, ({ world }) => {
      for (const e of world.events) if (e.type === 'hint') hints.push(e.text);
    });
    expect(new Set(hints).size).toBe(hints.length);
    expect(hints).toContain('bend.what_is_behind');
    expect(hints).toContain('bend.let_them_up');
    expect(hints).toContain('bend.real_is_harder');
    expect(run.world.phase).toBe('done');
  }, 30_000);

  test('plays the horn reply after the authored delay', () => {
    let pressed = -1;
    let replied = -1;
    play(sim(scene), careful, 60, ({ world }) => {
      if (pressed < 0 && world.horn.pressedAt >= 0) pressed = world.horn.pressedAt;
      for (const e of world.events) if (e.type === 'hornReply') replied = world.time;
    });
    expect(replied - pressed).toBeCloseTo(1.2, 1);
  });

  test('contact stops the car short of the bank and rewinds, and restart starts again', () => {
    const run = sim({ pass: 'B', variant: 'nothing', pathHelp: 'off' });
    const events: SimEvent[] = [];
    let last = 0;
    play(run, () => input({ steer: 0, throttle: 0.2 }), 60, ({ world }) => {
      events.push(...world.events);
      expect(world.player.speed).toBeGreaterThanOrEqual(0);
      last = world.player.speed;
    });
    expect(run.world.phase).toBe('rewind');
    expect(run.world.rewinds).toBe(1);
    expect(events.some((e) => e.type === 'mistake')).toBe(true);
    expect(last).toBeLessThan(40 / 3.6);
    const start = sim({ pass: 'B', variant: 'nothing', pathHelp: 'off' }).world;
    run.restart();
    expect(run.world).toMatchObject({ phase: 'driving', time: 0, attempt: 2, rewinds: 1, mistakes: [] });
    expect([run.world.player.x, run.world.player.z]).toEqual([start.player.x, start.player.z]);
  });

  test('draws every variant by weight from the seed', () => {
    const holder = { rng: 7 };
    const drawn = new Set(Array.from({ length: 100 }, () => pickVariant(level.passes[2], holder)));
    expect(drawn.size).toBe(level.passes[2].variants.length);
  });
});
