import { expect, test } from 'vitest';
import { Cues } from '../../src/audio/cues.ts';
import { input, sim } from '../drive/scene.ts';

test('the gate bell is heard up to the gate, not for one left well behind', () => {
  const run = sim();
  run.step(input({}));
  const { world } = run;
  const { player } = world;
  const at = (s: number) => ({ piece: player.piece, s });
  world.level = { ...world.level, passes: [{ ...world.level.passes[0]!, lines: [{ id: 'gate', kind: 'gate', lamp: 'gate', at: at(100), clear: at(114) }] }] };
  world.lamps = [{ id: 'gate', kind: 'gate', state: 'shut', since: 0 }];
  const cues = new Cues();
  const rings = (s: number) => {
    player.s = s;
    return cues.step(world).chips.includes('chip.bell');
  };
  expect(rings(80)).toBe(true);
  expect(rings(120)).toBe(true);
  expect(rings(180)).toBe(false);
});
