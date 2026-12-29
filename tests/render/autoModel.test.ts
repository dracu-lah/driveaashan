/** Budgets and parts of the auto-rickshaw. */
import { Box3, Mesh, type Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { makeAuto } from '../../src/render/vehicles/auto.ts';
import { createAutoControls } from '../../src/render/vehicles/autoControls.ts';
import { VEHICLES } from '../../src/sim/vehicle/index.ts';

const { auto } = VEHICLES;

function cost(root: Object3D): { draws: number; triangles: number } {
  let draws = 0;
  let triangles = 0;
  root.traverse((o) => {
    if (!(o instanceof Mesh) || !o.visible) return;
    draws++;
    const { index, attributes } = o.geometry;
    triangles += (index?.count ?? attributes.position!.count) / 3;
  });
  return { draws, triangles };
}

describe('the auto-rickshaw model', () => {
  const made = makeAuto();

  it('matches the size in the data', () => {
    const size = new Box3().setFromObject(made.car).getSize(new Vector3());
    expect(size.z).toBeCloseTo(auto.length, 1);
    expect(size.y).toBeCloseTo(auto.height, 1);
    expect(Math.abs(size.x - auto.width)).toBeLessThan(0.15);
  });

  it('stays in its budgets', () => {
    expect(cost(made.car).draws).toBeLessThanOrEqual(5);
    expect(cost(made.car).triangles).toBeLessThanOrEqual(3000);
    expect(cost(made.cabin).draws).toBeLessThanOrEqual(6);
    const panel = cost(createAutoControls(auto.gearControl).scene);
    expect(panel.draws).toBeLessThanOrEqual(4);
    expect(panel.triangles).toBeLessThanOrEqual(1500);
  });

  it('has two mirrors', () => {
    expect(Object.keys(made.cabin.userData.mirrors as object)).toEqual(['left', 'right']);
  });
});
