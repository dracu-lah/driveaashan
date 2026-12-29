/** The mistake view marks the cause: where the own body touched, and the box driven past. */
import { Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { createMarks } from '../../src/app/scene/marks.ts';
import { sim } from '../drive/scene.ts';

describe('what the mistake view rings', () => {
  const run = sim();
  const player = { ...run.world.player, x: 0, z: 0, heading: 0 };
  // A parked vehicle beside the left front corner, and another far off.
  const side = -(run.world.vehicle.width / 2 + 0.2);
  const square = (x: number, z: number) => [{ x, z }, { x: x - 1, z }, { x: x - 1, z: z - 1 }, { x, z: z - 1 }];
  run.world.outlines.splice(0, Infinity,
    { id: 'near', type: 'vehicle', points: square(side, -2), bottom: 0, top: 2 },
    { id: 'far', type: 'vehicle', points: square(30, -30), bottom: 0, top: 2 });
  const marks = createMarks(new Scene(), run);

  it('is the place touched', () => {
    const at = marks.mattered('contact', 0, player)!;
    expect(Math.hypot(at.x - side, at.z + 2)).toBeLessThan(1.2);
  });

  it('is nothing where nothing is near', () => {
    expect(marks.mattered('contact', 0, { ...player, x: 200 })).toBeNull();
  });
});
