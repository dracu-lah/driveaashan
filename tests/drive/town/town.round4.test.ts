/** Round 4: what town levels say and do at rails, lights and the roundabout. */
import { describe, expect, test } from 'vitest';
import { careful } from '../../../src/app/autopilot.ts';
import type { VehicleId } from '../../../src/sim/types.ts';
import type { Sim } from '../../../src/sim/world.ts';
import { play } from '../drivers.ts';
import { pedalsAndGears } from '../gears.ts';
import { input, loadLevel, sim } from '../scene.ts';

const run = (levelId: string, pass: string, variant: string, vehicle: VehicleId = 'small'): Sim => {
  loadLevel(levelId);
  return sim({ levelId, pass, variant, vehicle, pathHelp: 'full' });
};
const hints = (s: Sim): string[] => s.world.events.flatMap((e) => (e.type === 'hint' ? [e.text] : []));
/** The rail line with no gate of town.7, m along the pass. */
const RAIL_LINE = 272;
const front = (s: Sim): number => s.progress.u + 3;

test('a stop well short of the rail line asks for more road, until it is taken', () => {
  const s = run('town.7', 'A', 'nothing');
  let stoodShort = false;
  const wants: unknown[] = [];
  play(s, (now) => {
    const short = front(now) > RAIL_LINE - 14 && !stoodShort;
    return short ? { ...careful(now), throttle: 0, brake: 1 } : careful(now);
  }, 120, (now) => {
    const want = now.town.crossings.wants();
    if (want === 'forward') stoodShort = true;
    wants.push(want);
  });
  expect(wants).toContain('forward');
  expect(s.world.phase).toBe('done');
});

test('a train on its way is waited for, and going anyway names it', () => {
  const s = run('town.7', 'A', 'nothing');
  let coming = false;
  const said: string[] = [];
  play(s, (now) => (coming ? input({ throttle: 1 }) : careful(now)), 120, (now) => {
    said.push(...hints(now));
    coming ||= now.town.crossings.wants() === 'train';
  });
  expect(coming).toBe(true);
  expect(said).not.toContain('town.checked');
  expect(s.world.mistakes.map((m) => m.text)).toContain('town.train_coming');
});

test('the green light is spoken of while the car still stands', () => {
  const s = run('town.5', 'A', 'busy');
  let speed = NaN;
  play(s, careful, 90, (now) => {
    if (hints(now).includes('town.look_then_go')) speed = Math.abs(now.world.player.speed);
  });
  expect(speed).toBeLessThan(0.1);
});

test('driving into the queue past the light says to wait behind the line', () => {
  const s = run('town.5', 'C', 'busy');
  let go = false;
  play(s, (now) => {
    const queue = now.world.actors.find((a) => a.id === 'queue1');
    go ||= !!queue && Math.abs(now.world.player.speed) < 0.1 && now.town.crossings.stateOf('s2') === 'green' && now.progress.u > 120;
    return go ? input({ throttle: 1 }) : careful(now);
  }, 150);
  expect(s.world.mistakes.map((m) => m.text)).toContain('town.queue_contact');
});

// Nobody touches the wheel: the help alone takes the car round (round 4 M5).
describe.each(['small', 'larger'] as const)('%s car', (vehicle) => {
  test.each([15, 18, 20, 22])('path help keeps off the island at %d km/h', (kmh) => {
    const s = run('town.6', 'A', 'nothing', vehicle);
    play(s, (now) => pedalsAndGears(now, kmh / 3.6, false), 60);
    expect(s.world.mistakes.map((m) => m.text)).not.toContain('town.island');
    expect(s.world.phase).toBe('done');
  });
});

test('the indicator stops by itself once the turn is made', () => {
  const s = run('town.1', 'A', 'cars');
  let signalled = false;
  play(s, careful, 90, (now) => {
    signalled ||= now.world.player.indicator === 'left';
  });
  expect({ signalled, after: s.world.player.indicator }).toEqual({ signalled: true, after: 'off' });
});

test('a two-wheeler keeps its indicator on, and is told to turn it off', () => {
  const s = run('town.1', 'A', 'cars', 'scooter');
  const said: string[] = [];
  play(s, careful, 90, (now) => said.push(...hints(now)));
  expect({ told: said.filter((t) => t === 'town.signal_off').length, after: s.world.player.indicator }).toEqual({ told: 1, after: 'left' });
});

test('speeding up at night is warned before it is rewound', () => {
  const s = run('town.9', 'C', 'nothing');
  const said: string[] = [];
  play(s, () => input({ throttle: 1 }), 60, (now) => said.push(...hints(now)));
  expect(said).toContain('town.night_speed');
});
