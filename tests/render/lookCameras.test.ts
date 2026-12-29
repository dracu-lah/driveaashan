/** The cameras during a look to a side. */
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createCameras } from '../../src/render/player/cameras.ts';
import { sim } from '../drive/scene.ts';

const vehicle = sim().world.vehicle;
const pose = (speed = 0) => ({ ...sim().world.player, x: 0, y: 0, z: 0, heading: 0, speed });

function looking(view: 'tilted' | 'driver', side: -1 | 0 | 1, aspect: number, speed = 0, still = false) {
  const cameras = createCameras(vehicle, still);
  cameras.resize(aspect);
  cameras.setView(view, true);
  cameras.update(0, pose(speed), 0, 0);
  cameras.setLook(side);
  cameras.update(still ? 0 : 1, pose(speed), 0, 0);
  cameras.camera.updateMatrixWorld();
  return cameras.camera;
}

const inside = (p: Vector3) => Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1;

describe.each(['tilted', 'driver'] as const)('the %s view during a look', (view) => {
  it.each([360 / 640, 640 / 360])('shows the crossing road 5 to 40 m away, at aspect %f', (aspect) => {
    for (const side of [-1, 1] as const) {
      const camera = looking(view, side, aspect);
      for (const away of [5, 20, 40]) {
        expect(inside(new Vector3(side * away, 0.8, -6).project(camera)), `${side * away} m`).toBe(true);
      }
    }
  });

  it('keeps the road ahead at speed', () => {
    for (const side of [-1, 1] as const) {
      expect(inside(new Vector3(0, 0, -40).project(looking(view, side, 360 / 640, 12)))).toBe(true);
    }
  });

  it('cuts with reduced motion and comes back after', () => {
    const cut = looking(view, 1, 1, 0, true).position;
    expect(cut.distanceTo(looking(view, 1, 1).position)).toBeLessThan(1e-6);
    const back = createCameras(vehicle);
    back.setView(view, true);
    for (const side of [0, 1, 0] as const) {
      back.setLook(side);
      back.update(1, pose(), 0, 0);
    }
    const plain = looking(view, 0, 1);
    expect(back.camera.position.distanceTo(plain.position)).toBeLessThan(1e-6);
    expect(back.camera.fov).toBe(plain.fov);
  });
});

it('keeps some of the own vehicle in the outside picture', () => {
  for (const aspect of [360 / 640, 640 / 360]) {
    expect(inside(new Vector3(0, 0.8, 0).project(looking('tilted', 1, aspect)))).toBe(true);
  }
});
