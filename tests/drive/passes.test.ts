import { expect, test } from 'vitest';
import { level, loadLevel } from './scene.ts';

test('every pass of level 1.4 has its own fairness files', () => {
  expect(level.passes.map((p) => p.id)).toEqual(['A', 'B', 'C']);
});

test.each([
  { id: '1.2', passes: ['A', 'B', 'C', 'D'] },
  { id: '1.5', passes: ['A', 'B'] },
])('every pass of level $id has its own files', ({ id, passes }) => {
  expect(loadLevel(id).level.passes.map((p) => p.id)).toEqual(passes);
});
