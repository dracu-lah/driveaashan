import { describe, expect, test } from 'vitest';
import { LEVEL_IDS, chapterOf, hasLevel } from '../../src/app/loader.ts';
import { CHAPTER, isOpen, neededFor, nextAfter, nextStop, TOWN, townRoute } from '../../src/app/progress.ts';

const save = (more: { stars?: Record<string, number>; opened?: boolean; comeBack?: string[] } = {}) => ({ stars: {}, opened: false, comeBack: [], ...more });

describe('the town chapter', () => {
  test('its levels are on the town page, not the village road', () => {
    expect(TOWN.length).toBeGreaterThan(0);
    expect(TOWN.every((id) => chapterOf(id) === 'town' && LEVEL_IDS.includes(id))).toBe(true);
    expect(CHAPTER.some((id) => TOWN.includes(id))).toBe(false);
  });

  test('the bus and the lorry have no town page yet', () => {
    for (const vehicle of ['car', 'scooter', 'motorcycle', 'auto'] as const) expect(townRoute(vehicle)).toBe(TOWN);
    for (const vehicle of ['bus', 'lorry'] as const) expect(townRoute(vehicle)).toEqual([]);
  });

  test('opens after 1.6 has a star, is left for later, or all are opened', () => {
    expect(neededFor(save(), 'town.1')).toBe('1.6');
    expect(nextStop(save(), TOWN)).toBeUndefined();
    for (const open of [save({ stars: { '1.6': 1 } }), save({ comeBack: ['1.6'] }), save({ opened: true })]) expect(nextStop(open, TOWN)).toBe('town.1');
    // A star already there is never shut again.
    expect(isOpen(save({ stars: { 'town.1': 1 } }), 'town.1')).toBe(true);
  });

  test('next leads on to the first stop without a star, and after the tenth to the town page', () => {
    const upTo = (n: number) => save({ stars: { '1.6': 1, ...Object.fromEntries(TOWN.slice(0, n).map((id) => [id, 1])) } });
    expect(nextAfter(upTo(3), 'town.3')).toBe('town.4');
    expect(nextAfter(upTo(9), 'town.9')).toBe('town.10');
    expect(TOWN).toHaveLength(10);
    // Nothing left: the results say only "Next", and it opens the map.
    expect(nextAfter(upTo(10), 'town.10')).toBeUndefined();
  });

  test('an old save opens the village road as before', () => {
    expect(nextStop(save({ stars: { '1.1': 3 } }))).toBe('1.2');
    expect(isOpen(save(), '1.1')).toBe(true);
    expect(isOpen(save(), '1.2')).toBe(false);
  });

  test('an address that names no level is known', () => {
    for (const id of ['town.1', 'warmup', 'busy', '1.3-practice']) expect(hasLevel(id)).toBe(true);
    for (const id of ['town.99', 'nothing', '']) expect(hasLevel(id)).toBe(false);
  });
});
