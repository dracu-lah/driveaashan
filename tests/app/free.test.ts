/** The free drive keeps a level's roads and traffic and drops its lessons. */
import { describe, expect, test } from 'vitest';
import { askFree, FREE_LEVELS, freeFrom, freeLevel } from '../../src/app/free.ts';
import { loadLevel } from '../drive/scene.ts';

describe.each(Object.values(FREE_LEVELS))('the free drive on %s', (id) => {
  const { level } = loadLevel(id);
  const free = freeLevel(level, { road: 'town', night: true, rain: true });

  test('rewinds for a touch, or well off the road, alone', () => {
    expect(free.rules.filter((rule) => rule.then === 'rewind').map((rule) => rule.type)).toEqual(['contact', 'offRoad']);
    expect(free.rules.length).toBeGreaterThan(1);
  });

  test('has no prompts, bays or boxes, and the chosen sky on every pass', () => {
    for (const pass of free.passes) {
      expect(pass.beats.flatMap((beat) => beat.do).every((action) => 'send' in action)).toBe(true);
      expect([pass.parkIn, pass.stopIn]).toEqual([undefined, undefined]);
      expect(pass.variants.every((v) => v.light === 'night' && v.weather === 'rain')).toBe(true);
    }
  });
});

test('the address carries the choice and lets it go', () => {
  const query = new URLSearchParams('test');
  askFree(query, { road: 'village', night: false, rain: true });
  expect(freeFrom(query)).toEqual({ road: 'village', night: false, rain: true });
  askFree(query, null);
  expect(query.toString()).toBe('test=');
});
