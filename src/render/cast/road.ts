/** Things on and beside the road. The driver comes from +z; the road surface is y = 0. */
import { CircleGeometry, CylinderGeometry, Group, TorusGeometry } from 'three';
import { Parts, place } from '../kit.ts';
import { CAST } from './colours.ts';
import { actor, chain, glow, lit, part, pivot } from './rig.ts';

/** A flat ragged patch just above the road. */
function patch(p: Parts, colour: Parameters<Parts['add']>[1], rx: number, rz: number, y: number, x = 0, z = 0): void {
  const g = new CircleGeometry(1, 11);
  const at = g.getAttribute('position');
  for (let i = 1; i < at.count; i++) {
    const wobble = 0.82 + 0.18 * Math.sin((i % 11) * 2.7);
    at.setXY(i, at.getX(i) * wobble, at.getY(i) * wobble);
  }
  g.scale(rx, rz, 1);
  p.add(g, colour, place(x, y, z, -Math.PI / 2));
}

/** Without water it is a dry hole. A branch is stuck in it, as people here do to warn. */
export function makePothole(water = true): Group {
  return actor(
    water ? 'pothole' : 'dryPothole',
    () => {
      const p = new Parts();
      patch(p, CAST.soil, 1.25, 1.55, 0.008);
      patch(p, water ? CAST.wet : 'interior', 0.98, 1.25, 0.014);
      // The broken far edge stands up: flat paint alone is under a pixel high at 40 m.
      for (let i = 0; i < 12; i++) {
        const a = i * 0.52;
        const tall = Math.sin(a) < 0 ? 0.25 - (i % 3) * 0.06 : 0.06;
        p.box(i % 2 ? CAST.soil : CAST.stone, 0.34 + (i % 2) * 0.1, tall, 0.17, Math.cos(a) * 1.14, tall * 0.4, Math.sin(a) * 1.42, (i % 3 - 1) * 0.2, -a + Math.PI / 2);
      }
      // Tall and bushy: the level squeezes the model to the hole's size.
      branch(p, 0.45, -0.35, 1.15, 2);
      const g = p.group('pothole');
      if (!water) return g;
      glow(g, 'water', (w) => patch(w, CAST.water, 0.78, 1.0, 0.022));
      pivot(g, 'ripple', 0, 0.028, 0, (w) => {
        w.add(new TorusGeometry(0.34, 0.012, 3, 16), 'white', place(0, 0, 0, Math.PI / 2));
      });
      return g;
    },
    water ? (g) => {
      const ripple = part(g, 'ripple');
      return (t) => {
        const k = 0.3 + ((t * 0.6) % 1);
        ripple.scale.set(k, 1, k * 1.25);
      };
    } : undefined,
  );
}

/** A hump across one lane with no paint: only its shape and the worn top give it away. */
export function makeSpeedBreaker(): Group {
  return actor('breaker', () => {
    const p = new Parts();
    const hump = new CylinderGeometry(1, 1, 3.5, 10, 1, false, 0, Math.PI);
    hump.rotateZ(Math.PI / 2);
    hump.scale(1, 0.22, 0.5);
    p.add(hump, 'interior');
    // The worn crest catches the sky; the foot on each side lies in shade.
    p.box(CAST.stone, 3.45, 0.04, 0.46, 0, 0.21, 0);
    p.box('signBlack', 3.5, 0.07, 0.06, 0, 0.04, 0.51);
    for (const z of [-0.68, 0.68]) p.box(CAST.wet, 3.5, 0.012, 0.36, 0, 0.006, z);
    for (let i = 0; i < 7; i++) p.ball(CAST.stone, 0.05, -1.7 + i * 0.57, 0.02, 0.62 + (i % 3) * 0.08);
    return p.group('breaker');
  });
}

function branch(p: Parts, x: number, z: number, tall: number, bushy = 1): void {
  p.bar('wood', [x, 0, z], [x + 0.08, tall, z], 0.06 * bushy);
  for (let i = 0; i < 5; i++) {
    p.ball(i % 2 ? 'leafLight' : CAST.leaf, 0.2 * bushy, x + 0.08 + Math.sin(i * 2.4) * 0.22 * bushy, tall - 0.1 + (i % 3) * 0.15 * bushy, z + Math.cos(i * 2.4) * 0.14 * bushy, [1.1, 0.7, 0.9]);
  }
}

/** A trench along the edge, its red soil beside it and green branches stuck in as the warning. */
export function makeDugEdge(): Group {
  return actor(
    'dugEdge',
    () => {
      const p = new Parts();
      p.box(CAST.wet, 0.8, 0.02, 4.2, 0, 0.012, 0);
      for (let i = 0; i < 5; i++) p.post(CAST.soil, 0.06, 0.5, 0.34 + (i % 2) * 0.12, 0.75, 0.18, -1.7 + i * 0.85, 7);
      for (let i = 0; i < 6; i++) p.box(CAST.stone, 0.22, 0.14, 0.18, -0.45 + (i % 2) * 0.1, 0.07, -1.9 + i * 0.75, 0, i);
      const g = p.group('dugEdge');
      for (const [name, x, z] of [['branchA', -0.15, 2.2], ['branchB', 0.35, -0.1], ['branchC', -0.1, -2.2]] as const) {
        pivot(g, name, x, 0, z, (b) => branch(b, 0, 0, 0.8));
      }
      return g;
    },
    (g) => {
      const branches = ['branchA', 'branchB', 'branchC'].map((name) => part(g, name));
      return (t) => {
        branches.forEach((b, i) => {
          b.rotation.z = Math.sin(t * 1.8 + i * 2) * 0.05;
        });
      };
    },
  );
}

/** Red and white boards on legs with a flashing lamp. */
export function makeBarricade(): Group {
  return actor(
    'barricade',
    () => {
      const p = new Parts();
      for (const x of [-0.85, 0.85]) {
        for (const z of [-0.25, 0.25]) p.bar(CAST.steel, [x, 0, z], [x, 1.05, 0], 0.06);
      }
      for (const y of [0.55, 0.98]) {
        for (let i = 0; i < 7; i++) p.box(i % 2 ? CAST.warnStripe : CAST.warn, 0.29, 0.28, 0.05, -0.87 + i * 0.29, y, 0.02);
      }
      p.box(CAST.dark, 0.2, 0.08, 0.14, 0, 1.16, 0);
      const g = p.group('barricade');
      glow(g, 'lamp', (l) => l.ball(CAST.indicator, 0.13, 0, 1.3, 0));
      return g;
    },
    (g) => {
      const lamp = part(g, 'lamp');
      return (t) => {
        lamp.visible = lit(t);
      };
    },
  );
}

/** A fallen palm leaf lying half across the lane. */
export function makeCoconutLeaf(): Group {
  return actor('frond', () => {
    const p = new Parts();
    chain(p, CAST.leafDry, 0.09, [-1.8, 0.07, 0.3], [-0.4, 0.1, -0.05], [0.9, 0.08, -0.1], [1.9, 0.06, 0.15]);
    for (let i = 0; i < 17; i++) {
      const x = -1.4 + i * 0.2;
      for (const s of [-1, 1]) {
        const reach = 0.75 - Math.abs(i - 8) * 0.04;
        const colour = (i + s) % 3 === 0 ? CAST.leafDry : i % 2 ? 'leafDeep' : CAST.leaf;
        p.bar(colour, [x, 0.08, 0], [x + 0.28, 0.03 + ((i * 7 + s + 7) % 4) * 0.09, s * reach], 0.085);
      }
    }
    p.box('brown', 0.5, 0.16, 0.3, -1.85, 0.09, 0.3, 0, 0.3);
    return p.group('frond');
  });
}

/** An open drain at the edge, with one cover slab broken and tipped in. */
export function makeOpenDrain(): Group {
  return actor('drain', () => {
    const p = new Parts();
    p.box(CAST.wet, 0.62, 0.02, 5, 0, 0.01, 0);
    p.box(CAST.water, 0.3, 0.01, 4.4, 0, 0.024, 0);
    for (const x of [-0.4, 0.4]) for (let i = 0; i < 5; i++) p.box(i % 2 ? 'laterite' : 'lateriteDeep', 0.18, 0.16, 0.98, x, 0.08, -2 + i);
    p.box(CAST.stone, 0.95, 0.1, 0.9, 0, 0.2, -2.0);
    p.box(CAST.stone, 0.95, 0.1, 0.9, 0.06, 0.16, -0.9, 0, 0, 0.3);
    p.box(CAST.stone, 0.95, 0.1, 0.9, 0, 0.2, 2.0);
    for (const z of [-0.2, 1.3]) p.bar(CAST.warn, [0.45, 0, z], [0.45, 1.0, z], 0.1);
    p.bar(CAST.warn, [0.45, 0.85, -0.2], [0.45, 0.85, 1.3], 0.07);
    branch(p, 0, 0.55, 0.9);
    return p.group('drain');
  });
}

const GATE = 3.9;

/** Rails across the road, a gate post on the left and an arm that lowers and lifts. */
export function makeLevelCrossing(): Group {
  return actor(
    'crossing',
    () => {
      const p = new Parts();
      for (const z of [-1.3, -2.8]) p.box(CAST.steel, 8, 0.06, 0.09, 0, 0.03, z);
      for (let x = -3.8; x <= 3.8; x += 0.63) p.box('wood', 0.24, 0.02, 2.2, x, 0.01, -2.05);
      p.box(CAST.dark, 0.3, 1.1, 0.3, -2.3, 0.55, 0);
      p.post(CAST.stone, 0.09, 0.09, 1.6, -2.65, 1.3, 0);
      for (const a of [0.7, -0.7]) p.box(CAST.warnStripe, 0.9, 0.14, 0.05, -2.65, 2.3, 0.06, 0, 0, a);
      const g = p.group('crossing');
      pivot(g, 'arm', -2.3, 1.05, 0, (a) => {
        for (let i = 0; i < 8; i++) {
          a.box(i % 2 ? CAST.warnStripe : CAST.warn, GATE / 8, 0.17, 0.09, (i + 0.5) * (GATE / 8), 0, 0);
          if (i % 2) a.box(CAST.warn, 0.03, 0.34, 0.03, (i + 0.5) * (GATE / 8), -0.24, 0);
        }
        a.box(CAST.dark, 0.3, 0.3, 0.18, -0.2, 0, 0);
      });
      for (const [name, x] of [['lampL', -2.9], ['lampR', -2.4]] as const) glow(g, name, (l) => l.add(new CylinderGeometry(0.13, 0.13, 0.06, 10), 'red', place(x, 1.85, 0.1, Math.PI / 2)));
      return g;
    },
    (g) => {
      const arm = part(g, 'arm');
      const left = part(g, 'lampL');
      const right = part(g, 'lampR');
      return (t) => {
        // Down for most of the time, up for a while: 0 is closed.
        const open = Math.min(1, Math.max(0, Math.sin(t * 0.4 - 1.2) * 2));
        arm.rotation.z = open * 1.35;
        left.visible = open === 0 && lit(t);
        right.visible = open === 0 && !lit(t);
      };
    },
  );
}
