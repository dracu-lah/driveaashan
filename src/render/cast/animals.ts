/** Animals that stop a car. Facing -z, feet on the ground. */
import { Group } from 'three';
import { Parts } from '../kit.ts';
import { actor, chain, part, pivot } from './rig.ts';

export function makeCow(): Group {
  return actor(
    'cow',
    () => {
      const p = new Parts();
      p.box('mundu', 0.6, 0.66, 1.45, 0, 0.98, 0);
      p.box('brown', 0.62, 0.4, 0.5, 0, 1.06, 0.25);
      p.box('brown', 0.62, 0.34, 0.3, 0, 0.92, -0.45);
      p.ball('mundu', 0.2, 0, 1.3, -0.5, [1, 0.8, 1.2]);
      p.ball('shirtPink', 0.15, 0, 0.62, 0.35);
      for (const x of [-0.21, 0.21]) {
        for (const z of [-0.55, 0.55]) {
          p.box('mundu', 0.14, 0.68, 0.16, x, 0.34, z);
          p.box('dark', 0.15, 0.1, 0.17, x, 0.05, z);
        }
      }
      const g = p.group('cow');
      pivot(g, 'head', 0, 1.14, -0.66, (h) => {
        h.bar('mundu', [0, 0, 0], [0, 0.14, -0.3], 0.28);
        h.box('brown', 0.3, 0.3, 0.42, 0, 0.12, -0.42, -0.35);
        h.box('shirtPink', 0.24, 0.16, 0.1, 0, 0.02, -0.64, -0.35);
        for (const s of [-1, 1]) {
          h.bar('greyHair', [s * 0.11, 0.27, -0.34], [s * 0.24, 0.48, -0.3], 0.06);
          h.box('brown', 0.2, 0.08, 0.12, s * 0.24, 0.2, -0.32, 0, 0, s * -0.3);
        }
      });
      pivot(g, 'tail', 0, 1.26, 0.72, (t) => {
        chain(t, 'mundu', 0.06, [0, 0, 0], [0, -0.3, 0.12], [0, -0.7, 0.13]);
        t.box('dark', 0.11, 0.24, 0.11, 0, -0.8, 0.13);
      });
      return g;
    },
    (g) => {
      const head = part(g, 'head');
      const tail = part(g, 'tail');
      return (t) => {
        head.rotation.x = Math.sin(t * 0.9) * 0.14 - 0.05;
        tail.rotation.z = Math.sin(t * 2.3) * 0.5;
      };
    },
  );
}

/** Curled up on the warm road. */
export function makeSleepingDog(): Group {
  return actor(
    'sleepingDog',
    () => {
      const g = new Group();
      g.name = 'sleepingDog';
      pivot(g, 'body', 0, 0, 0, (p) => {
        p.ball('dog', 0.2, 0, 0.17, 0.05, [1.5, 0.95, 2.1]);
        p.ball('dog', 0.17, 0.08, 0.16, 0.34, [1.5, 1, 1.2]);
        p.bar('dog', [0.22, 0.08, 0.38], [-0.2, 0.06, 0.52], 0.09);
        // A pale back and haunch, so the curl stands out from the tar.
        p.ball('straw', 0.13, 0, 0.29, -0.06, [1.3, 0.8, 1.9]);
        p.ball('straw', 0.1, 0.1, 0.29, 0.34, [1.4, 0.9, 1.2]);
        for (const z of [-0.3, -0.12]) p.box('dog', 0.4, 0.07, 0.09, -0.32, 0.04, z);
      });
      pivot(g, 'head', -0.08, 0.14, -0.42, (p) => {
        p.box('dog', 0.2, 0.17, 0.22, 0, 0.01, 0);
        p.box('cream', 0.09, 0.05, 0.24, -0.01, 0.1, -0.06);
        p.box('dog', 0.11, 0.09, 0.16, -0.02, -0.03, -0.17);
        p.box('dark', 0.06, 0.05, 0.05, -0.02, -0.02, -0.26);
        for (const s of [-1, 1]) p.box('brown', 0.07, 0.15, 0.06, s * 0.1, 0.11, 0.04, 0, 0, s * -0.6);
      });
      pivot(g, 'ear', 0.04, 0.24, -0.38, (p) => p.box('brown', 0.07, 0.13, 0.05, 0, 0.05, 0));
      // A little over life size, or it vanishes into the road.
      for (const child of g.children) {
        child.position.multiplyScalar(1.5);
        child.scale.setScalar(1.5);
      }
      return g;
    },
    (g) => {
      const body = part(g, 'body');
      const ear = part(g, 'ear');
      return (t) => {
        body.scale.y = 1.5 * (1 + Math.sin(t * 2) * 0.05);
        ear.rotation.z = Math.sin(t * 1.3) > 0.9 ? Math.sin(t * 20) * 0.4 : 0;
      };
    },
  );
}
