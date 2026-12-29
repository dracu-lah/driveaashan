import { expect, test } from 'vitest';
import { createYard, nearBay } from '../../src/app/parking.ts';
import type { HelperState } from '../../src/ui/parking/index.tsx';
import { scenes, start } from '../drive/drivers/1.5.ts';

test.each(['A', 'B'])('pass %s comes into the reach of the driver view only at its bay', (pass) => {
  const { run, driver } = start(pass, scenes.find((s) => s.pass === pass)!.variant, 'small');
  const near: boolean[] = [];
  const step = run.step.bind(run);
  run.step = (input) => {
    step(input);
    near.push(nearBay(run));
  };
  expect(nearBay(run)).toBe(false);
  driver.until(() => void driver.park());
  // Not on the way there, and standing in the bay at the end.
  expect(near.indexOf(true)).toBeGreaterThan(near.length / 2);
  expect(near.at(-1)).toBe(true);
});

/** A yard with a screen that only remembers what it was told. */
function yard() {
  const shown = { canWalk: false, walking: false, helper: 'off' as HelperState, calls: 0, tap: () => {} };
  const made = createYard(
    (walk) => {
      shown.tap = walk;
      return { canWalk: (on) => void (shown.canWalk = on), walking: (on) => void (shown.walking = on), helper: (state) => void (shown.helper = state), turn: () => {}, close: () => {} };
    },
    () => shown.calls++,
  );
  return { made, shown };
}

test('getting down works only while the car stands, and ends when it moves', () => {
  const { run } = start('A', scenes.find((s) => s.pass === 'A')!.variant, 'small');
  const { made, shown } = yard();
  run.world.player.speed = 1;
  made.step(run, true);
  shown.tap();
  expect([shown.canWalk, made.walking]).toEqual([false, false]);
  run.world.player.speed = 0;
  made.step(run, true);
  shown.tap();
  expect(made.walking).toBe(true);
  run.world.player.speed = 0.5;
  made.step(run, true);
  expect([made.walking, shown.walking]).toEqual([false, false]);
});

test('the helper calls a car backing into its bay and goes quiet near the end', () => {
  const { run, driver } = start('A', scenes.find((s) => s.pass === 'A')!.variant, 'small');
  const { made, shown } = yard();
  const { player } = run.world;
  driver.until(() => void driver.park());
  // Parked nose in: turn the car about in its bay, so that its back looks at the far end.
  player.selector = 'R';
  player.x += run.world.vehicle.wheelbase * Math.sin(player.heading);
  player.z -= run.world.vehicle.wheelbase * Math.cos(player.heading);
  player.heading += Math.PI;
  const heard: HelperState[] = [];
  for (let back = -4; back < 2; back += 0.25) {
    const x = player.x;
    const z = player.z;
    player.x -= back * Math.sin(player.heading);
    player.z += back * Math.cos(player.heading);
    made.step(run, true);
    heard.push(shown.helper);
    player.x = x;
    player.z = z;
  }
  expect(heard.join()).toMatch(/come.*quiet/);
  expect(shown.calls).toBeGreaterThan(0);
  player.selector = 'D';
  made.step(run, true);
  expect(shown.helper).toBe('off');
});
