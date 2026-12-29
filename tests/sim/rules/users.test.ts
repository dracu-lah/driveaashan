/** What the road users of chapter 1 do, in the running simulation. */
import { describe, expect, test } from 'vitest';
import type { ActorSpec } from '../../../src/sim/types.ts';
import { run, scene } from './straight.ts';

const parked = (s: number, part: Partial<ActorSpec> = {}): ActorSpec => ({
  id: 'other', type: 'scooter', heading: 'same', parkedAt: { piece: 'S', s }, after: 'passPlayer', ...part,
});

describe('road users', () => {
  test('a parked one stays until a beat sends it, then overtakes on the right without contact', () => {
    const sim = scene({
      actors: [parked(10)],
      beats: [{ when: { after: 2 }, do: [{ send: 'other', go: 'passPlayer' }] }],
    });
    run(sim, 1.9);
    expect(sim.world.actors[0].s).toBeCloseTo(10, 6);
    const events = run(sim, 10);
    expect(sim.world.actors[0].s).toBeGreaterThan(30);
    expect(events.filter((e) => e.type === 'contact')).toEqual([]);
  });

  test('flashOnce waits for the player to stop, flashes once and passes', () => {
    const sim = scene({ t: -2, actors: [{ id: 'other', type: 'auto', heading: 'oncoming', parkedAt: { piece: 'S', s: 60 }, after: 'flashOnce' }] });
    const events = run(sim, 40);
    expect(events.filter((e) => e.type === 'flash')).toHaveLength(1);
    expect(sim.world.actors[0].z).toBeGreaterThan(sim.world.player.z);
    expect(events.filter((e) => e.type === 'contact')).toEqual([]);
  });

  test('a follower sounds the horn once, and backs away only after a rear look with R selected', () => {
    const sim = scene({ actors: [parked(14, { after: 'hornOnceBehind' })] });
    const events = run(sim, 8);
    expect(events.filter((e) => e.type === 'hornReply')).toHaveLength(1);
    const from = sim.world.actors[0].s;
    sim.step({ steer: 0, throttle: 0, brake: 1, frontBrake: 0, clutch: 0, handbrake: false, gear: 'R', look: null, horn: false, indicator: null, holdSpeed: false, door: null });
    run(sim, 3, { brake: 1 });
    expect(sim.world.actors[0].s).toBe(from);
    run(sim, 3, (s) => ({ brake: 1, look: s.world.looks.last.rear === undefined ? 'rear' : null }));
    expect(sim.world.actors[0].s).toBeLessThan(from - 1);
  });

  test('a follower with a pause stops halfway', () => {
    const sim = scene({ actors: [parked(17, { after: 'makeRoom', pauseSeconds: 2 })] });
    run(sim, 0.1, { gear: 'R', brake: 1 });
    run(sim, 0.1, { brake: 1, look: 'rear' });
    const speeds: number[] = [];
    run(sim, 12, (s) => {
      speeds.push(s.world.actors[0].speed);
      return { throttle: s.world.player.speed > -1 ? 0.3 : 0 };
    });
    expect(speeds.join(',')).toMatch(/-[\d.]+(,0){100,},-/);
  });

  test('a walker always steps clear', () => {
    const sim = scene({ actors: [{ id: 'other', type: 'walker', heading: 'oncoming', t: 1.2, parkedAt: { piece: 'S', s: 30 }, after: 'walkOn' }] });
    const events = run(sim, 8, { throttle: 0.6 });
    expect(sim.world.player.s).toBeGreaterThan(35);
    expect(events.filter((e) => e.type === 'contact')).toEqual([]);
  });

  test('a crossing walker goes over once sent, and going ahead is not giving way', () => {
    const walker: ActorSpec = { id: 'other', type: 'walker', heading: 'crossing', side: 'left', parkedAt: { piece: 'S', s: 40 }, after: 'walkOn' };
    const sim = scene({
      s: 30,
      actors: [walker],
      rules: [{ type: 'walkerNotGivenWay', piece: 'S', from: 39, to: 41, then: 'rewind', text: 'x' }],
      beats: [{ when: { after: 0.1 }, do: [{ send: 'other', go: 'walkOn' }] }],
    });
    run(sim, 1);
    const t = sim.world.actors[0].t;
    run(sim, 6, { throttle: 0.6 });
    expect(sim.world.actors[0].t).toBeGreaterThan(t);
    expect(sim.world.mistakes.map((m) => m.rule)).toContain('walkerNotGivenWay');
  });
});
