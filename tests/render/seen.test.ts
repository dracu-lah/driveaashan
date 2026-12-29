/** What the player must be able to see on the road: hills, the stop, the bay. */
import { Scene } from 'three';
import { describe, expect, it } from 'vitest';
import drill from '../../roads/drill-hill.json';
import flat from '../../roads/P02.json';
import { createMarks } from '../../src/app/scene/marks.ts';
import { placeBay } from '../../src/sim/bay.ts';
import { dropAt, steep } from '../../src/render/road/slope.ts';
import { SIGN_KINDS } from '../../src/render/road/signs.ts';
import type { Road } from '../../src/sim/types.ts';
import { sim } from '../drive/scene.ts';

describe('a graded road', () => {
  it('has ground that falls away beside it, and a flat one has none', () => {
    expect(steep(drill as unknown as Road, 60)).toBe(1);
    expect(dropAt(drill as unknown as Road, 60, 12)).toBeGreaterThan(2);
    expect(dropAt(drill as unknown as Road, 60, 2)).toBe(0);
    expect(dropAt(flat as unknown as Road, 60, 12)).toBe(0);
  });

  it('has signs for going up and down', () => {
    expect(SIGN_KINDS).toEqual(expect.arrayContaining(['hillUp', 'hillDown']));
  });
});

describe('the bay to end in', () => {
  it('is marked before the first step', () => {
    const run = sim({ levelId: 'park.1', pass: 'A', variant: 'between', vehicle: 'small', gearbox: 'auto', pathHelp: 'off' });
    const scene = new Scene();
    createMarks(scene, run);
    const bay = placeBay(run.path, run.pass.parkIn!);
    expect(scene.children.some((c) => Math.hypot(c.position.x - bay.x, c.position.z - bay.z) < 0.1)).toBe(true);
  });
});
