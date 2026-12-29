/** Level 1.2: the arrival, and the beats that answer how a hump was taken. */
import { describe, expect, test } from 'vitest';
import { careful, fast } from './drivers.ts';
import { drive, humpWise, level, steersFor, texts, toHump, variantsOf } from './drivers/1.2.ts';
import { sim } from './scene.ts';

describe('the arrival', () => {
  /** Weaves across the whole road and past both edges. */
  const wild = steersFor(({ world }) => (Math.floor(world.time / 3) % 2 ? 6 : -6), 30);

  test.each([
    { name: 'fast', driver: fast, pathHelp: 'full' as const },
    { name: 'wild', driver: wild, pathHelp: 'off' as const },
  ])('a $name driver meets no hazard, hint or mistake in the quiet zone', ({ driver, pathHelp }) => {
    const { events } = drive('D', driver, { pathHelp });
    const quiet = events.filter((e) => e.piece === 'P16' && e.s >= 110 && e.s <= 260);
    expect(quiet.filter((e) => e.type !== 'sceneDone')).toEqual([]);
  });

  test('has one advice line, after 260 m, and nobody on the road', () => {
    const { run, events } = drive('D', careful);
    const hints = events.filter((e) => e.type === 'hint');
    expect(hints).toMatchObject([{ text: 'arrive.go_gently', piece: 'P16' }]);
    expect(hints[0].s).toBeGreaterThan(260);
    expect(run.world.actors).toEqual([]);
    expect(run.world.mistakes).toEqual([]);
    expect(level.stars.safe.passes).not.toContain('D');
  });
});

describe('beats at the hump', () => {
  test('names the hump after a wide swerve round it', () => {
    const wide = steersFor((run) => (toHump(run) < 9 ? -5 : -1.4), 10);
    expect(texts(drive('A', wide, { pathHelp: 'off' }))).toContain('hump.people_walk');
  });

  test('compares the crossing of the first hump', () => {
    const { events } = drive('A', humpWise);
    expect(events).toContainEqual(expect.objectContaining({ type: 'hint', text: 'hump.smooth' }));
  });

  test('puts the brake glow out', () => {
    const { events } = drive('A', humpWise);
    const glows = events.flatMap((e) => (e.type === 'action' && 'glow' in e.action ? [String(e.action.glow)] : []));
    expect(glows).toEqual(['brake', 'off']);
  });
});

test('a restart does not say the hints already passed again', () => {
  const run = sim({ levelId: '1.2', pass: 'A', variant: variantsOf('A')[0], pathHelp: 'off' });
  const said: string[] = [];
  const go = (until: number): void => {
    while (run.world.player.s < until) {
      run.step(humpWise(run));
      said.push(...run.world.events.flatMap((e) => (e.type === 'hint' ? [e.text] : [])));
    }
  };
  go(60);
  run.restart();
  go(60);
  expect(said.filter((text) => text === 'hump.watch_auto')).toHaveLength(1);
  expect(said.filter((text) => text === 'hump.brake_before')).toHaveLength(1);
});
