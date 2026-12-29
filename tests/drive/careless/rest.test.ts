/** No level is left out of the table, and every stop box asked for is on the road. */
import { readdirSync } from 'node:fs';
import { expect, test } from 'vitest';
import { loadLevel } from '../scene.ts';
import { teaching } from './table.ts';

test('every teaching level is in one chapter', () => {
  expect(teaching.filter((id) => !/^(1\.|warmup|2w|auto|bus|lorry|park|town\.)/.test(id))).toEqual([]);
});

const all = readdirSync(new URL('../../../content/levels/', import.meta.url)).map((file) => file.replace('.json', ''));

test.each(all)('%s: each pass with a box has one painted', (id) => {
  const { level } = loadLevel(id);
  for (const pass of level.passes) {
    const wanted = pass.stopIn ?? pass.mustStop;
    if (!wanted) continue;
    const painted = level.props.filter(
      (p) => p.type === 'stopBox' && p.piece === wanted.piece && p.s >= wanted.from - 4 && p.s <= wanted.to + 4 &&
        (!p.passes || p.passes.includes(pass.id)),
    );
    expect(painted, `pass ${pass.id}`).not.toEqual([]);
  }
});
