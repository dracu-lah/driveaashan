import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { loadLevel, scenesOf } from '../../src/app/loader.ts';
import type { Level } from '../../src/sim/types.ts';
import { createSim } from '../../src/sim/world.ts';
import { checkLevel, checkLevels } from '../../tools/content/check.ts';
import { pedals } from '../drive/gears.ts';
import { input } from '../drive/scene.ts';

describe('loading', () => {
  test.each([
    ['1.4', 11],
    ['warmup', 1],
    ['drill', 1],
  ])('%s runs from its file', async (id, count) => {
    const { level, roads } = await loadLevel(id);
    const scenes = scenesOf(level);
    expect(scenes).toHaveLength(count);
    for (const { pass, variant } of scenes) {
      const run = createSim(
        { levelId: level.id, pass, variant, seed: 1, vehicle: level.defaults.vehicle, gearbox: 'auto', pathHelp: 'full', assisted: false },
        level,
        roads,
      );
      for (let i = 0; i < 180; i++) run.step(input(pedals(run.world.player.speed, 15 / 3.6)));
      expect(run.world.stepCount).toBeGreaterThan(0);
    }
  });

  test('a level or road that is not there is named', async () => {
    await expect(loadLevel('9.9')).rejects.toThrow('content/levels/9.9.json');
  });
});

const FILE = 'content/levels/1.4.json';

/** The problems of 1.4 after one change to it. */
function broken(change: (level: any) => void): string {
  const level = JSON.parse(readFileSync(FILE, 'utf8')) as Level;
  change(level);
  return checkLevel(FILE, level).join('\n');
}

describe('checks', () => {
  test('the levels as they are pass', () => {
    expect(checkLevels()).toEqual([]);
  });

  test.each<[string, (level: any) => void, string]>([
    ['a wrong key', (l) => (l.passes[0].holdOnSlop = true), 'passes.0.holdOnSlop: unknown key; allowed: id, prompted'],
    ['a missing key', (l) => delete l.passes[0].end, 'passes.0.end: is missing'],
    ['two conditions in one', (l) => (l.passes[0].beats[0].when.after = 1), 'needs exactly one of: at, toBend'],
    ['an unknown rule', (l) => (l.rules[0].type = 'tooSlow'), 'rules.0.type'],
    ['missing text', (l) => (l.passes[0].beats[0].do[0].hint = 'bend.nowhere'), 'passes[0].beats[0].do[0].hint: en bend.nowhere: missing'],
    ['a station off the road', (l) => (l.passes[0].start.s = 900), 'passes[0].start.s: 900 is off runin-P05'],
    ['a pose off the road', (l) => (l.passes[0].restart.t = 9), 'passes[0].restart.t: 9 is off the road'],
    ['a piece of another path', (l) => (l.passes[1].end.piece = 'runin-P05'), 'passes[1].end.piece'],
    ['a station read the other way', (l) => delete l.passes[2].start.rev, 'passes[2].start.rev'],
    ['an unknown road user', (l) => (l.passes[0].beats[7].when.seen = 'nobody'), 'no road user in this pass "nobody"'],
    ['an unknown vehicle', (l) => (l.defaults.vehicle = 'tank'), 'defaults.vehicle: no vehicle "tank"; allowed: small'],
    ['an unknown vehicle in the list', (l) => (l.vehicles = ['small', 'tank']), 'vehicles[1]'],
    ['a rewind with no source', (l) => (l.rules[6].then = 'rewind'), 'rules[6].then: wentFirst has no source'],
    ['a slow-enough cue unprompted', (l) => (l.passes[2].beats = [{ when: { toBend: 50 }, do: [{ cue: 'stopStrip' }] }]), 'only in a prompted pass'],
  ])('%s fails', (_, change, message) => {
    expect(broken(change)).toContain(message);
  });

  test.each<[string, object, (level: any) => void, string]>([
    ['a hint', { from: 30, to: 40 }, () => {}, 'hint inside a quiet zone'],
    ['a restart', { from: 10, to: 14 }, () => {}, 'passes[0].restart: restart inside a quiet zone'],
    ['an added restart', { from: 20, to: 24 }, (l) => (l.passes[0].restarts = [{ piece: 'P05', s: 22, t: -0.75, kmh: 0 }]), 'passes[0].restarts[0]: restart'],
    ['a parked road user', { from: 110, to: 120 }, () => {}, 'parkedAt: road user inside a quiet zone'],
    ['something to hit', { from: 130, to: 140 }, (l) => (l.blockers[0].back = 0), 'blockers[0]: something to hit'],
    ['a mistake', { from: 65, to: 70 }, () => {}, 'rules[0].from: mistake inside a quiet zone'],
  ])('%s in a quiet zone fails', (_, zone, change, message) => {
    const found = broken((l) => {
      l.quiet = [{ piece: 'P05', ...zone }];
      change(l);
    });
    expect(found).toContain(message);
  });
});
