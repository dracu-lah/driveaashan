/** A rule or a stop that asks for a box has one painted for that part. */
import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { Level } from '../../src/sim/types.ts';

const dir = new URL('../../content/levels/', import.meta.url);
const levels = readdirSync(dir)
  .filter((file) => /^(auto|bus|lorry|park)\./.test(file))
  .map((file) => JSON.parse(readFileSync(new URL(file, dir), 'utf8')) as Level);

test.each(levels)('$id', (level) => {
  const boxed = (pass: string): boolean => level.props.some((p) => p.type === 'stopBox' && (!p.passes || p.passes.includes(pass)));
  for (const pass of level.passes) {
    const asked = !!pass.stopIn || level.rules.some((r) => r.type === 'missedStopBox' && (!r.passes || r.passes.includes(pass.id)));
    if (asked) expect([pass.id, boxed(pass.id)]).toEqual([pass.id, true]);
  }
});
