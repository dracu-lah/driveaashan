/** Loaded and crowded two-wheelers. Facing -z, rear wheel at the origin. */
import { Group } from 'three';
import { makeScooter, VEHICLE_SIZES } from '../traffic/cars.ts';
import { Parts } from '../kit.ts';
import { addRider } from '../traffic/people.ts';
import { CAST } from './colours.ts';
import { actor, blinkers, blinking, fuse } from './rig.ts';

function twoWheeler(key: string, paint: 'maroon' | 'blue' | 'teal', load: (p: Parts) => void): Group {
  return actor(
    key,
    () => {
      const g = makeScooter(paint, false);
      fuse(g.children[0]!, load);
      blinkers(g, [[-0.26, 0.82, 0.42], [0.26, 0.82, 0.42], [-0.3, 0.98, -1.08], [0.3, 0.98, -1.08]], 0.09);
      g.userData.size = VEHICLE_SIZES.scooter;
      return g;
    },
    blinking,
  );
}

/** A tall square box behind the rider. No name on it. */
export function makeDeliveryRider(): Group {
  return twoWheeler('delivery', 'teal', (p) => {
    addRider(p, 0.3, 0.84, 'maroon', 'white');
    p.box('red', 0.56, 0.56, 0.42, 0, 1.18, 0.3);
    p.box(CAST.warnStripe, 0.57, 0.07, 0.43, 0, 1.3, 0.3);
    p.box(CAST.dark, 0.6, 0.06, 0.46, 0, 1.49, 0.3);
  });
}

/** An open crate of fish on the carrier, wider than the scooter. */
export function makeFishSeller(): Group {
  return twoWheeler('fish', 'blue', (p) => {
    addRider(p, 0.3, 0.84, 'shirtLeaf', 'red');
    p.box('blue', 0.86, 0.34, 0.5, 0, 1.02, 0.34);
    p.box(CAST.steel, 0.78, 0.05, 0.42, 0, 1.21, 0.34);
    for (let i = 0; i < 5; i++) p.ball(CAST.water, 0.09, -0.3 + i * 0.15, 1.25, 0.34 + (i % 2 ? 0.07 : -0.07), [0.6, 0.5, 1.8]);
    p.box(CAST.dark, 0.9, 0.04, 0.54, 0, 0.83, 0.34);
  });
}

/** Two grown people and a child on one scooter, all in helmets. */
export function makeFamilyScooter(): Group {
  return twoWheeler('family', 'maroon', (p) => {
    addRider(p, 0.3, 0.86, 'shirtSky', 'white');
    addRider(p, -0.08, 0.9, 'shirtPink', 'red');
    p.box('plum', 0.44, 0.06, 0.4, 0, 0.86, 0.05);
    p.bar('yellow', [0, 0.95, -0.66], [0, 1.24, -0.68], 0.22);
    p.ball('blue', 0.13, 0, 1.4, -0.7);
    for (const s of [-1, 1]) p.bar('dark', [s * 0.08, 0.95, -0.62], [s * 0.14, 0.62, -0.8], 0.09);
  });
}
