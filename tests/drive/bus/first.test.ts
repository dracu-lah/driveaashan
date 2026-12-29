/** Levels bus.1 to bus.4. */
import { describe, expect, test } from 'vitest';
import { careful } from '../../../src/app/autopilot.ts';
import { carefully, drive, notes, passes, stars, start, turningEarly, type Driver } from './driver.ts';

describe.each(['bus.1', 'bus.2', 'bus.3', 'bus.4'])('%s', (id) => {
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

/** Presses the pedal and lets it go again, over and over, then drives as `after`. */
const pumping = (after: Driver): Driver => (run, step) => (step < 240 ? { brake: step % 30 < 12 ? 1 : 0 } : after(run, step));

test('bus.1: pumping the brake empties the air', () => {
  const run = drive(start('bus.1', 'B'), pumping(carefully()));
  expect([run.world.phase, notes(run)]).toEqual(['rewind', ['bus.pumped']]);
});

test('bus.1: moving off with the door open is caught', () => {
  const run = drive(start('bus.1', 'A'), (r) => (r.world.player.air < 5 ? {} : { throttle: 0.5 }));
  expect(notes(run)).toContain('bus.door_open');
});

test('bus.4: braking late throws the passengers and passes the box', () => {
  const late: Driver = (run) => (run.world.player.z > -105 ? { throttle: 0.6 } : { brake: 1 });
  const run = drive(start('bus.4', 'A'), late);
  expect(notes(run)).toEqual(expect.arrayContaining(['bus.rough', 'bus.missed_box']));
});

test('bus.2: turning early puts a rear wheel off the road', () => {
  const run = drive(start('bus.2', 'A'), turningEarly((r) => careful(r)));
  expect([run.world.phase, notes(run)]).toEqual(['rewind', ['bus.off_road']]);
});

test('bus.3: turning hard from the stop swings the tail into the wall', () => {
  const hard: Driver = () => ({ throttle: 0.3, steer: 1, look: null });
  const run = drive(start('bus.3', 'B'), hard);
  expect([run.world.phase, notes(run)]).toEqual(['rewind', ['bus.look_first', 'bus.tail_hit']]);
});

test('bus.4: the foot brake alone fades on the long hill', () => {
  // One long press that is never let go, so no air is wasted.
  const footOnly: Driver = (run) => ({ brake: Math.max(0.06, Math.min(1, 0.15 + (run.world.player.speed - 22 / 3.6) * 0.3)) });
  const run = drive(start('bus.4', 'C'), footOnly);
  expect([run.world.phase, notes(run)]).toEqual(['rewind', ['bus.faded']]);
});

test('bus.4: the low gear holds the same hill with cool brakes', () => {
  const run = start('bus.4', 'C');
  let hottest = 0;
  drive(run, (r) => {
    hottest = Math.max(hottest, r.world.player.heat);
    return { holdSpeed: true };
  });
  expect([run.world.phase, notes(run)]).toEqual(['done', []]);
  expect(hottest).toBeLessThan(0.1);
});
