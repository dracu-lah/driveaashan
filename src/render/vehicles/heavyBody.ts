/**
 * The outside of the bus, the lorry and the small goods carrier: one body mesh
 * and two front wheels that steer. Origin: rear axle on the ground, forward = -z.
 */
import { Group, Mesh } from 'three';
import type { PlayerState, Vehicle } from '../../sim/types.ts';
import { material, Parts } from '../kit.ts';

const MOST_STEER = 0.75;

export function mesh(name: string, build: (p: Parts) => void): Mesh {
  const p = new Parts();
  build(p);
  return p.mesh(name);
}

export function heavyOutside(vehicle: Vehicle, body: (p: Parts) => void) {
  const model = new Group();
  model.name = vehicle.id;
  const { wheelRadius: radius, tyreWidth, rearTyreWidth = tyreWidth, trackFront, trackRear, wheelbase } = vehicle;
  model.add(mesh('body', (p) => {
    body(p);
    for (const s of [-1, 1]) p.wheel(radius, rearTyreWidth, s * (trackRear / 2), 0);
  }));
  const wheels = [-1, 1].map((s) => {
    const made = mesh('frontWheel', (p) => p.wheel(radius, tyreWidth, (s * trackFront) / 2, 0));
    made.geometry.translate((-s * trackFront) / 2, -radius, 0);
    const wheel = new Mesh(made.geometry, material);
    wheel.position.set((s * trackFront) / 2, radius, -wheelbase);
    model.add(wheel);
    return wheel;
  });

  return {
    model,
    update(state: PlayerState): void {
      model.position.set(state.x, state.y, state.z);
      model.rotation.y = -state.heading;
      const steer = -Math.max(-MOST_STEER, Math.min(MOST_STEER, state.steer));
      for (const wheel of wheels) wheel.rotation.y = steer;
    },
  };
}
