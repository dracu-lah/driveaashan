/** Levels lorry.1 to lorry.4. */
import { describe, expect, test } from 'vitest';
import { careful } from '../../../src/app/autopilot.ts';
import { carefully, drive, notes, passes, stars, start, turningEarly, type Driver } from '../bus/driver.ts';
import { input } from '../scene.ts';

describe.each(['lorry.1', 'lorry.2', 'lorry.3', 'lorry.4'])('%s', (id) => {
  test('a careful driver finishes every pass with no note', () => {
    for (const { pass } of passes(id)) {
      const run = drive(start(id, pass));
      expect([pass, run.world.phase, notes(run)]).toEqual([pass, 'done', []]);
    }
  });

  test('a careful driver gets 3 stars', () => {
    expect(stars(id)).toBe(3);
  });
});

/** Seconds the same pedals take to reach 20 km/h. */
function toTwenty(pass: string): number {
  const run = start('lorry.1', pass);
  for (let i = 0; i < 3600 && run.world.player.speed < 20 / 3.6; i++) run.step(input({ throttle: 1 }));
  return run.world.time;
}

test('lorry.1: the carrier is slower when full', () => {
  expect(toTwenty('C')).toBeGreaterThan(toTwenty('A') * 1.3);
});

test('lorry.2: pumping the brake empties the air', () => {
  const pumping: Driver = (_, step) => ({ brake: step % 30 < 12 ? 1 : 0 });
  expect(notes(drive(start('lorry.2', 'B'), pumping))).toContain('bus.pumped');
});

test('lorry.3: starting down the hill without a low gear is caught at the top', () => {
  const run = drive(start('lorry.3', 'A'), () => ({ throttle: 0.2 }));
  expect([run.world.phase, notes(run)]).toEqual(['rewind', ['lorry.hold_late']]);
});

test('lorry.4: turning early is caught', () => {
  const run = drive(start('lorry.4', 'B'), turningEarly(carefully()));
  expect(run.world.phase).toBe('rewind');
  expect(notes(run)).toEqual(['bus.off_road']);
});

test('lorry.4: the careful driver of "Watch me once" clears the scooter', () => {
  const run = drive(start('lorry.4', 'B'), (r) => careful(r));
  expect(run.world.phase).toBe('done');
});
