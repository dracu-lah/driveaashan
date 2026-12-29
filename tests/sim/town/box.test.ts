import { describe, expect, test } from 'vitest';
import { createPath } from '../../../src/sim/path.ts';
import { createPaving } from '../../../src/sim/town/box.ts';
import { createSim } from '../../../src/sim/world.ts';
import { bareTown1, keptLeft, through, turner, type Line } from '../../drive/drivers/town.1.ts';
import { play } from '../../drive/drivers.ts';
import { config } from '../../drive/scene.ts';

const { level, roads } = bareTown1();
const paving = createPaving(createPath(roads, level.passes[0]!.path));

describe('the paving of a T-junction', () => {
  test.each([
    ['the middle', 0, 0],
    ['the far edge', 0, -2.9],
    ['the arm not driven', 40, 2],
    ['inside the rounded corner', -3.5, 4],
  ])('covers %s', (_, x, z) => expect(paving.covers(x, z)).toBe(true));

  test.each([
    ['beyond the kerb of a corner', -5, 5],
    ['past the straight edge', 0, -3.2],
    ['beside an arm', 40, 3.3],
    ['past the end of an arm', 95, 0],
  ])('does not cover %s', (_, x, z) => expect(paving.covers(x, z)).toBe(false));
});

test('a tyre in the box is on the road, past the edge of the line driven', () => {
  const texts = (paved: typeof roads, line: Line) => {
    const run = createSim(config({ levelId: 'town.1', pass: 'B', variant: 'nothing', pathHelp: 'off' }), level, paved);
    play(run, turner(line), 60);
    return run.world.mistakes.map((m) => m.text);
  };
  // A right turn taken very wide swings across the far half of the box.
  const wide = through(-3.5, 82, 90);
  expect(texts(roads, wide)).toEqual([]);
  const bare = Object.fromEntries(Object.entries(roads).map(([id, road]) => [id, { ...road, junction: undefined }]));
  expect(texts(bare, wide)).toContain('town.kerb');
  expect(texts(roads, keptLeft)).toEqual([]);
});
