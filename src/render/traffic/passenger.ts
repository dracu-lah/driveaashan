/** A person at a stop: a walker whose right arm can be held out to a driver. 4 draw calls. */
import { chain, pivot } from '../cast/rig.ts';
import { makeWalker, WALKERS } from './people.ts';

/** How far up from the side and how far it beats, radians: above the head, or it is a speck from a driver's distance. */
const OUT = 2.4;
const BEAT = 0.55;
/** While waving they stand larger than life, or they are a few pixels from the tilted camera. */
const HAILING = 1.4;

export function makePassenger(look = 3) {
  const w = WALKERS[look]!;
  const k = w.height / 1.7;
  const model = makeWalker(look, [1]);
  const arm = pivot(model, 'armR', 0.21 * k, 1.42 * k, 0, (p) => {
    chain(p, w.top, 0.085 * k, [0, 0, 0], [0.05 * k, -0.28 * k, 0]);
    chain(p, 'skin', 0.065 * k, [0.05 * k, -0.28 * k, 0], [0.08 * k, -0.59 * k, -0.02]);
  });
  return {
    model,
    wave(on: boolean, clock: number): void {
      arm.rotation.z = on ? OUT + Math.sin(clock * 6) * BEAT : 0;
      model.scale.setScalar(on ? HAILING : 1);
    },
  };
}
