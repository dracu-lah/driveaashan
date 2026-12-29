/** Level 1.5: each mistake, restarts and the bay ending. */
import { describe, expect, test } from 'vitest';
import { VEHICLES } from '../../src/sim/vehicle/index.ts';
import { AISLE, BAYS, level, start, texts, yardDriver } from './drivers/1.5.ts';
import { path } from '../sim/junction/route.ts';
import { pedals } from './gears.ts';
import { input, sim } from './scene.ts';

describe('mistakes', () => {
  test('a crooked stop is mentioned, and fixing it costs nothing', () => {
    const { run, driver } = start('B', 'nothing-car');
    driver.until(() => {
      const bay = BAYS.B;
      const to = path([80, -1.4], 0, [28], [7, -45], [7.5], [7, 45], [bay.from - 123.2]);
      const into = path(to.at(-1)!, 0, [6, 45], [bay.straight]);
      const short = into.slice(0, -30);
      driver.drive('D', [...to, ...short.slice(1)]);
      driver.wait(() => true, { handbrake: true });
      expect(texts(run)).toEqual(['yard.crooked']);
      driver.queue.push({ look: 'leftShoulder' }, { look: 'rightShoulder' });
      driver.wait(() => true, { gear: 'R', handbrake: true });
      driver.drive('R', [...short].reverse().concat(path(into[0], 180, [1.5]).slice(1)));
      driver.drive('D', into);
      driver.wait(() => true, { handbrake: true });
      driver.leave(into);
      driver.exit();
    });
    expect(run.world.rewinds).toBe(0);
    expect(run.world.phase).toBe('done');
    expect(run.world.habits).toEqual([true, true, true]);
  }, 120_000);

  test('reversing at once, without looking, toward a walker is rewound', () => {
    const { run, driver } = start('B', 'walker-scooter');
    driver.until(() => driver.leave(driver.park(), { look: false, waitInYard: false }));
    expect(run.world.phase).toBe('rewind');
    expect(texts(run)).toEqual(['yard.look_first', 'yard.behind_you']);
  }, 120_000);

  test('a late walker is in view before the car starts back', () => {
    const { run, driver } = start('B', 'late-nothing');
    driver.until(() => {
      driver.park();
      driver.wait(() => true, { gear: 'R', handbrake: true });
    });
    expect(run.world.actors[0].visible).toBe(true);
  }, 120_000);

  test('pulling out in front of someone is rewound, and restarts at the exit', () => {
    // The scripted walking pace is too slow to meet them, so it starts beside the exit.
    const near = structuredClone(level);
    near.passes[1].start = { piece: 'P11', s: 152.5, t: -5, kmh: 0 };
    const run = sim({ levelId: '1.5', pass: 'B', variant: 'nothing-car', pathHelp: 'off' }, near);
    const driver = yardDriver(run, VEHICLES.small);
    driver.until(() => driver.drive('D', path([152.5, -5], 0, [3, 45], [3], [7, -45], [20])));
    expect(run.world.phase).toBe('rewind');
    expect(texts(run)).toContain('yard.already_there');
    run.restart();
    expect(driver.at().s).toBeCloseTo(148, 0);
  }, 120_000);

  test('a touch at the front and at the back are named apart', () => {
    const front = start('B', 'nothing-car');
    front.driver.until(() => front.driver.drive('D', path([80, -1.4], 0, [28], [7, -45], [7.5], [7, 45], [4], [6, -90], [8])));
    expect(texts(front.run)).toEqual(['yard.front_touched']);
    front.run.restart();
    expect(front.driver.at().t).toBeCloseTo(AISLE, 0);

    const back = start('B', 'nothing-car');
    back.driver.until(() => {
      const aisle = path([80, -1.4], 0, [28], [7, -45], [7.5], [7, 45], [8]);
      back.driver.drive('D', aisle);
      const to = path(aisle.at(-1)!, 0, [6, 90]);
      back.driver.drive('D', to);
      back.driver.drive('R', path(to.at(-1)!, -90, [16]));
    });
    expect(texts(back.run)).toContain('yard.back_touched');
  }, 120_000);

  test('driving fast through the yard stretch is noted', () => {
    const { run } = start('B', 'nothing-car');
    for (let i = 0; i < 20 * 60 && run.world.player.z > -175; i++) run.step(input(pedals(run.world.player.speed, 20 / 3.6)));
    expect(texts(run)).toContain('yard.walking_pace');
  });
});

test.each([
  { turned: 0, phase: 'done' },
  { turned: -15, phase: 'driving' },
])('a pass that ends parked in a bay is $phase when $turned degrees off', ({ turned, phase }) => {
  const parked = structuredClone(level);
  const pose = parked.passes[1].restarts!.find((r) => r.onceStood)!;
  parked.passes[1].parkIn = { piece: 'P11', s: 136.04, t: -6.85, angle: 45, width: 2.6, length: 4.8 };
  parked.passes[1].start = { ...pose, angle: pose.angle! + turned };
  const run = sim({ levelId: '1.5', pass: 'B', variant: 'late-nothing', pathHelp: 'off' }, parked);
  for (let i = 0; i < 2 * 60; i++) run.step(input({ brake: 0.6 }));
  expect(run.world.phase).toBe(phase);
});

test('after standing in a bay, a restart puts the car back in it', () => {
  const near = structuredClone(level);
  const pose = near.passes[1].restarts!.find((r) => r.onceStood)!;
  near.passes[1].start = { ...pose };
  const run = sim({ levelId: '1.5', pass: 'B', variant: 'late-nothing', pathHelp: 'off' }, near);
  for (let i = 0; i < 2 * 60; i++) run.step(input({ brake: 0.6 }));
  const { x, z, heading } = run.world.player;
  for (let i = 0; i < 5 * 60 && run.world.phase === 'driving'; i++) run.step(input({ throttle: 0.5 }));
  expect(run.world.phase).toBe('rewind');
  run.restart();
  expect(run.world.player.x).toBeCloseTo(x, 0);
  expect(run.world.player.z).toBeCloseTo(z, 0);
  expect(run.world.player.heading).toBeCloseTo(heading, 1);
});

describe('beyond the mistake rows', () => {
  test('turning early touches the car parked in the next bay', () => {
    const { run, driver } = start('A', 'walker-car');
    driver.until(() => {
      const to = path([40, -1.4], 0, [68], [7, -45], [7.5], [7, 45], [BAYS.A.from - 4.25 - 123.2]);
      driver.drive('D', [...to, ...path(to.at(-1)!, 0, [6, -45], [3.95]).slice(1)]);
    });
    expect(run.world.rewinds).toBe(1);
  }, 120_000);

  test('a road user from behind stays in its lane while the player waits in the yard', () => {
    const behind = structuredClone(level);
    behind.passes[1].start = { piece: 'P11', s: 150, t: -8, kmh: 0 };
    behind.passes[1].variants[3].actors[0].parkedAt = { piece: 'P11', s: 100 };
    const run = sim({ levelId: '1.5', pass: 'B', variant: 'nothing-car', pathHelp: 'off' }, behind);
    for (let i = 0; i < 8 * 60; i++) run.step(input({ brake: 0.6 }));
    // The beat that sends it needs the car at 153.
    const driver = yardDriver(run, VEHICLES.small);
    driver.until(() => driver.drive('D', path([150, -8], 0, [4])));
    driver.until(() => driver.wait(() => run.world.actors[0].s > 145));
    expect(run.world.actors[0].t).toBeCloseTo(-0.75, 1);
  }, 120_000);
});
