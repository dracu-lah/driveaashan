/** town.5: each mistake at the lights is caught with its own card. */
import { expect, test } from 'vitest';
import { careful } from '../../../src/app/autopilot.ts';
import type { Driver } from '../drivers.ts';
import { drive, heedless, onwardFrom, run } from './lights.ts';

test.each([['A', 'nothing', 'town.ran_red'], ['B', 'busy', 'town.ran_amber']])('pass %s: driving on is caught', (pass, variant, text) => {
  expect(drive(run('town.5', pass, variant), heedless)).toMatchObject({ phase: 'rewind', texts: [text] });
});

test('going the moment it turns green meets the cycle still inside', () => {
  const eager: Driver = (s) => (s.world.lamps[0]!.state === 'green' && s.progress.u < 100 ? heedless(s) : careful(s));
  expect(drive(run('town.5', 'A', 'busy'), eager)).toMatchObject({ phase: 'rewind', texts: ['town.still_inside'] });
});

test('turning right without a signal is noted', () => {
  const dark: Driver = (s) => ({ ...careful(s), indicator: null });
  expect(drive(run('town.5', 'B', 'busy'), dark)).toMatchObject({ phase: 'done', texts: ['town.signal_lights_right'], rewinds: 0 });
});

test('following a queue into the junction on green is noted, and the queue moves off', () => {
  const result = drive(run('town.5', 'C', 'busy'), onwardFrom(190));
  expect(result.texts).toContain('town.road_full');
  expect(result).toMatchObject({ phase: 'done', rewinds: 0 });
});
