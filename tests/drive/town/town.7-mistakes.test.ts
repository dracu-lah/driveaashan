/** town.7: each mistake at the two crossings is caught with its own card. */
import { expect, test } from 'vitest';
import { careful } from '../../../src/app/autopilot.ts';
import { play, type Driver } from '../drivers.ts';
import { input } from '../scene.ts';
import { drive, heedless, onwardFrom, run } from './lights.ts';

test.each(['A', 'C'])('pass %s: driving at the closing gate is caught', (pass) => {
  expect(drive(run('town.7', pass, 'train'), heedless)).toMatchObject({ phase: 'rewind', texts: ['town.ran_gate'] });
});

test.each(['A', 'B', 'C'])('pass %s: not stopping to look at the open crossing is caught', (pass) => {
  expect(drive(run('town.7', pass, 'nothing'), onwardFrom(180))).toMatchObject({ phase: 'rewind', texts: ['town.no_gate'] });
});

test('following the queue onto the rails is caught', () => {
  expect(drive(run('town.7', 'B', 'train'), onwardFrom(100))).toMatchObject({ phase: 'rewind', texts: ['town.on_rails'] });
});

test('overtaking the queue at the gate is caught', () => {
  const round: Driver = (s) => (s.progress.u < 132 ? careful(s) : { ...heedless(s), steer: s.world.player.t < 0.8 ? 0.2 : 0 });
  expect(drive(run('town.7', 'B', 'train'), round)).toMatchObject({ phase: 'rewind', texts: ['town.pass_at_rails'] });
});

test('a check made while standing holds however long the learner waits, and says so', () => {
  const scene = run('town.7', 'A', 'nothing');
  const said: string[] = [];
  let checked = Infinity;
  const patient: Driver = (s) => (s.world.time > checked && s.world.time < checked + 20 ? input({ brake: 0.6, handbrake: true }) : careful(s));
  play(scene, patient, 200, ({ world }) => {
    for (const event of world.events) if (event.type === 'hint') said.push(event.text);
    if (checked === Infinity && said.includes('town.checked')) checked = world.time;
  });
  expect(said).toContain('town.checked');
  expect(said).not.toContain('town.check_again');
  expect({ phase: scene.world.phase, texts: scene.world.mistakes.map((m) => m.text) }).toEqual({ phase: 'done', texts: [] });
});
