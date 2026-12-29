/** Budgets and parts of the bus, lorry and small goods carrier. */
import { Box3, type BufferAttribute, Mesh, type Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { blindZones, createBlindAreas } from '../../src/render/road/blindAreas.ts';
import { createControlsView } from '../../src/render/player/controlsView.ts';
import { createTraces } from '../../src/render/road/traces.ts';
import { makeBus } from '../../src/render/vehicles/bus.ts';
import { makeGoodsCarrier } from '../../src/render/vehicles/goods.ts';
import { makeLorry } from '../../src/render/vehicles/lorry.ts';
import { loadShare } from '../../src/render/vehicles/load.ts';
import type { PlayerState } from '../../src/sim/types.ts';
import { VEHICLES } from '../../src/sim/vehicle/index.ts';

const player = (over: Partial<PlayerState> = {}): PlayerState =>
  ({
    x: 0, y: 0, z: 0, heading: 0, heave: 0, steer: 0, throttle: 0, brake: 0, clutch: 0, handbrake: false,
    gear: 1, air: 8, door: 'closed', load: -1, shift: { kind: null, t: 0, from: 1, to: 1 }, ...over,
  }) as PlayerState;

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

const moving = (cabin: Object3D): number[] =>
  Array.from((cabin.getObjectByName('moving') as Mesh).geometry.getAttribute('position').array);

for (const [id, make] of [['bus', makeBus], ['lorry', makeLorry], ['goodsCarrier', makeGoodsCarrier]] as const) {
  describe(`the ${id} model`, () => {
    const vehicle = VEHICLES[id];
    const made = make();
    made.update(player({ load: (vehicle.loads?.length ?? 0) - 1 }));

    it('matches the size in the data, mirrors aside', () => {
      const size = new Box3().setFromObject(made.car).getSize(new Vector3());
      expect(Math.abs(size.z - vehicle.length)).toBeLessThan(0.45);
      expect(Math.abs(size.y - vehicle.height)).toBeLessThan(0.1);
      expect(Math.abs(size.x - vehicle.width)).toBeLessThan(0.55);
    });

    it('stays in its budgets', () => {
      expect(cost(made.car).draws).toBeLessThanOrEqual(5);
      expect(cost(made.car).triangles).toBeLessThanOrEqual(3000);
      expect(cost(made.cabin).draws).toBeLessThanOrEqual(6);
      expect(cost(made.cabin).triangles).toBeLessThanOrEqual(3000);
      const panel = cost(createControlsView(vehicle.gearControl, { longLever: true }).scene);
      expect(panel.draws).toBeLessThanOrEqual(4);
      expect(panel.triangles).toBeLessThanOrEqual(1500);
    });

    it('has two mirrors', () => {
      expect(Object.keys(made.cabin.userData.mirrors as object)).toEqual(['left', 'right']);
    });

    it('moves the wheel, hands, lever and feet with the pose', () => {
      made.update(player());
      const rest = moving(made.cabin);
      for (const change of [
        { steer: 0.2 },
        { clutch: 1 },
        { brake: 1 },
        { throttle: 1 },
        { handbrake: true },
        { shift: { kind: 'up', t: 0.6, from: 1, to: 2 } as PlayerState['shift'] },
      ]) {
        made.update(player(change));
        expect(moving(made.cabin), JSON.stringify(change)).not.toEqual(rest);
        made.update(player());
        expect(moving(made.cabin)).toEqual(rest);
      }
    });
  });
}

it('opens the bus doors', () => {
  const bus = makeBus();
  const doors = bus.car.getObjectByName('doors')!;
  const moved = () => (bus.cabin.getObjectByName('moving') as Mesh).geometry.getAttribute('position') as BufferAttribute;
  bus.update(player());
  const shut = Array.from(moved().array);
  bus.update(player({ door: 'open' }));
  expect(doors.position.z).toBeGreaterThan(0.5);
  expect(Array.from(moved().array)).not.toEqual(shut);
});

it('shows an empty, a half and a full load on the lorry', () => {
  const { lorry } = VEHICLES;
  expect([-1, 0, 1].map((load) => loadShare(lorry, load))).toEqual([0, 0.5, 1]);
  const made = makeLorry();
  const load = made.car.getObjectByName('load') as Mesh;
  const drawn = [-1, 0, 1].map((n) => {
    made.update(player({ load: n }));
    return load.visible ? load.geometry.drawRange.count : 0;
  });
  expect(drawn).toEqual([0, load.geometry.index!.count / 2, load.geometry.index!.count]);
});

it('draws traces only where the vehicle has driven', () => {
  const traces = createTraces(VEHICLES.bus);
  const position = traces.mesh.geometry.getAttribute('position').array as Float32Array;
  const drawn = () => position.filter((v) => v !== 0).length;
  traces.update(player({ z: -0.001 }));
  expect(drawn()).toBe(0);
  traces.update(player({ z: -0.3 }));
  expect(drawn()).toBeGreaterThan(0);
  traces.clear();
  expect(drawn()).toBe(0);
  // A restart somewhere else draws no line across.
  traces.update(player());
  traces.update(player({ x: 40 }));
  expect(drawn()).toBe(0);
});

it('gives hidden ground in front, on the left and behind', () => {
  for (const id of ['bus', 'lorry', 'goodsCarrier'] as const) {
    const zones = blindZones(VEHICLES[id]);
    expect(zones.map((z) => z.side)).toEqual(['front', 'left', 'behind']);
    expect(zones[1]!.points.every(([right]) => right <= -VEHICLES[id].width / 2)).toBe(true);
    expect(cost(createBlindAreas(VEHICLES[id]).mesh).draws).toBe(0);
  }
});
