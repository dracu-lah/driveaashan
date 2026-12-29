import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { habitKey, nextTime } from '../../src/app/nextTime.ts';
import { createI18n } from '../../src/app/i18n.ts';
import { createPath, pathU, pointOnPath } from '../../src/sim/path.ts';
import type { Level, Mistake, TextKey, World } from '../../src/sim/types.ts';
import { loadLevel, sim } from '../drive/scene.ts';

const read = (path: string) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8'));
/** The line as the game has it: a level kind's own lines are not all in next.json. */
const line = (lang: 'en' | 'ml', key: TextKey) => createI18n(lang).line(key);

/** Every rule that stops the drive, in every level. */
const stopping = [
  '1.1', '1.2', '1.3', '1.3-practice', '1.4', '1.5', '1.6', '2w.1', '2w.2', '2w.3', 'auto.1', 'auto.2', 'auto.3', 'auto.4',
  'auto.5', 'auto.6', 'auto.7', 'bus.1', 'bus.2', 'bus.3', 'bus.4', 'bus.5', 'bus.6', 'bus.7', 'bus.8', 'busy', 'lorry.1',
  'lorry.2', 'lorry.3', 'lorry.4', 'lorry.5', 'lorry.6', 'lorry.7', 'lorry.8', 'park.1', 'park.2', 'park.3', 'park.4',
  'park.5', 'park.6', 'park.7', 'park.8', 'town.1',
].flatMap((id) => {
  const level = read(`content/levels/${id}.json`) as Level;
  return (level.rules ?? []).filter((r) => r.then === 'rewind').map((rule) => ({ id, level, rule }));
});

test('every mistake that stops the drive says what to do next time, with its numbers filled', () => {
  for (const { id, level, rule } of stopping) {
    const { next, params } = nextTime({ level } as World, { rule: rule.type, text: rule.text } as Mistake, 5);
    for (const lang of ['en', 'ml'] as const) {
      expect(line(lang, next), `${id} ${next} ${lang}`).toBeDefined();
      expect(createI18n(lang).t(next, params), `${id} ${next} ${lang}`).not.toMatch(/[{}]|^next\./);
    }
  }
});

test('the number is the one the level judges by', () => {
  const level = read('content/levels/bus.4.json') as Level;
  expect(nextTime({ level } as World, { rule: 'zoneSpeed', text: 'bus.too_fast' } as Mistake, 0).params.speed).toBe(30);
  expect(nextTime({ level } as World, { rule: 'tooFast', text: 'bend.too_fast' } as Mistake, 5).params.speed).toBe(15);
  expect(nextTime({ level } as World, { rule: 'zoneSpeed', text: 'busy.children.poor' } as Mistake, 0).params.speed).toBe(20);
});

test.each(['town.2', 'town.6'])('%s: the card names the speed the hint names', (id) => {
  const level = read(`content/levels/${id}.json`) as Level;
  const rule = level.rules.find((r) => r.type === 'junctionSpeed')!;
  expect(nextTime({ level } as World, { rule: rule.type, text: rule.text } as Mistake, 0).params.speed).toBe(20);
});

test('a person left behind and an end driven past are not told to stop in a box', () => {
  const level = read('content/levels/auto.5.json') as Level;
  for (const text of ['stop.left_waiting', 'stop.getting_on', 'drive.past_end'] as const) {
    const { next } = nextTime({ level } as World, { rule: 'missedStopBox', text } as Mistake, 0);
    expect(next).not.toBe('next.missedStopBox');
    for (const lang of ['en', 'ml'] as const) expect(line(lang, next), `${next} ${lang}`).toBeDefined();
  }
});

test('a kerb cut on the inside of a turn is told to go further, not to steer earlier', () => {
  const { level } = loadLevel('town.1');
  const { world } = sim({ levelId: 'town.1', pass: 'A', variant: level.passes[0]!.variants[0]!.id, vehicle: 'small' });
  const path = createPath(world.roads, level.passes[0]!.path);
  const bend = pathU(path, 'town-t1-left', world.roads['town-t1-left']!.length / 2);
  /** The advice for the player standing `t` metres right of centre at `u`. */
  const at = (u: number, t: number) => {
    const { x, z } = pointOnPath(path, u, t, { x: 0, y: 0, z: 0, heading: 0 });
    Object.assign(world.player, { x, z });
    return nextTime(world, { rule: 'offRoad', text: 'town.kerb' } as Mistake, 4).next;
  };
  expect(at(bend, -3)).toBe('next.offRoad.inside');
  expect(at(bend, 3)).toBe('next.offRoad');
  expect(at(10, -3)).toBe('next.offRoad');
  for (const lang of ['en', 'ml'] as const) expect(line(lang, 'next.offRoad.inside')).toBeDefined();
});

test('the look before braking names its mirror, as the lesson does', () => {
  const habit = loadLevel('1.2').level.stars.careful.find((h) => h.type === 'lookedBefore')!;
  expect(habitKey(habit)).toBe('habit.lookedBefore.mirrorBraking');
});
