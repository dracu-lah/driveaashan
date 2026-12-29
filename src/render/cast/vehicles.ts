/** Vehicles the game did not have yet. Own unbranded shapes; origin as in `cars.ts`. */
import { Group } from 'three';
import { headBoard, makeAutoRickshaw, makeTrafficLorry, makeVan, type Size, VEHICLE_SIZES } from '../traffic/cars.ts';
import { Parts, place } from '../kit.ts';
import { makeWalker } from '../traffic/people.ts';
import { CAST } from './colours.ts';
import { actor, blinkers, blinking, fuse, glow, lit, part, pivot } from './rig.ts';

const CAST_SIZES = {
  tipper: { length: 6.8, width: 2.5, height: 3.1, rear: 1.7 },
  pushcart: { length: 3.2, width: 1.3, height: 1.7, rear: 1.0 },
} satisfies Record<string, Size>;

/** A white van with a red band and roof lamps. No cross: that emblem is protected. */
export function makeAmbulance(): Group {
  const { width, height, rear } = VEHICLE_SIZES.van;
  return actor(
    'ambulance',
    () => {
      const g = makeVan('white');
      fuse(g.children[0]!, (p) => {
        for (const s of [-1, 1]) p.box('red', 0.02, 0.24, 3.1, s * (width / 2 + 0.012), 0.82, -1.0);
        p.box('red', width - 0.1, 0.22, 0.03, 0, 0.7, -2.82);
        p.box('red', width - 0.1, 0.24, 0.02, 0, 0.82, rear + 0.015);
        p.box('dark', 0.95, 0.07, 0.26, 0, height + 0.03, -1.4);
      });
      for (const [name, colour, x] of [['lampL', 'red', -0.26], ['lampR', 'blue', 0.26]] as const) {
        glow(g, name, (p) => p.box(colour, 0.4, 0.18, 0.24, x, height + 0.14, -1.4));
      }
      g.userData.size = VEHICLE_SIZES.van;
      return g;
    },
    (g) => {
      const left = part(g, 'lampL');
      const right = part(g, 'lampR');
      return (t) => {
        left.visible = lit(t, 3);
        right.visible = !left.visible;
      };
    },
  );
}

/** Heaped laterite in a steel tub with a raised lip over the cab. */
export function makeTipper(): Group {
  return actor(
    'tipper',
    () => {
      const size = CAST_SIZES.tipper;
      const p = new Parts();
      const wb = 3.8;
      const nose = size.length - size.rear;
      for (const x of [-1.0, 1.0]) for (const z of [0.55, -0.55, -wb]) p.wheel(0.52, 0.32, x, z);
      p.box('dark', 1.2, 0.3, 6.3, 0, 0.9, -(nose - size.rear) / 2);
      p.side('green', [[wb - 0.55, 0.9], [wb + 0.7, 0.6], [nose, 0.6], [nose, 1.9], [nose - 0.16, 2.6], [nose - 0.4, 2.75], [wb - 0.55, 2.75]], 2.35);
      p.box('glass', 2.05, 0.66, 0.04, 0, 2.18, -(nose - 0.06), 0.2);
      headBoard(p, nose - 0.14, 2.55, 2.3);
      p.side('concreteDeep', [[-size.rear, 1.55], [-1.2, 1.15], [wb - 0.85, 1.15], [wb - 0.72, 2.55], [-size.rear - 0.05, 2.55]], size.width);
      for (const f of [-1.2, -0.2, 0.8, 1.8]) for (const s of [-1, 1]) p.box('dark', 0.06, 1.3, 0.12, s * 1.27, 1.86, -f);
      p.side('soil', [[-1.5, 2.54], [-0.4, 3.02], [0.4, 2.85], [1.4, 3.1], [2.7, 2.54]], 2.2);
      p.box('dark', 2.3, 0.3, 0.14, 0, 0.75, -(nose - 0.06));
      p.box('white', 2.3, 0.16, 0.04, 0, 1.0, size.rear + 0.02);
      for (const s of [-1, 1]) {
        p.box('lamp', 0.24, 0.14, 0.04, s * 0.82, 0.92, -(nose + 0.01));
        p.box('red', 0.28, 0.18, 0.04, s * 0.9, 0.8, size.rear + 0.05);
        p.box('dark', 0.1, 0.36, 0.16, s * 1.3, 2.15, -(nose - 0.2));
      }
      const g = p.group('tipper');
      blinkers(g, [[-1.15, 1.3, size.rear + 0.05], [1.15, 1.3, size.rear + 0.05], [-1.1, 1.1, -(nose + 0.02)], [1.1, 1.1, -(nose + 0.02)]], 0.18);
      g.userData.size = size;
      return g;
    },
    blinking,
  );
}

/** A small three-wheeled carrier with pipes sticking out behind and a red rag on them. */
export function makeGoodsAuto(): Group {
  return actor(
    'goodsAuto',
    () => {
      const g = makeAutoRickshaw(true);
      fuse(g.children[0]!, (p) => {
        for (const [x, y] of [[-0.3, 1.04], [0, 1.04], [0.3, 1.04], [-0.15, 1.2], [0.15, 1.2]] as const) {
          p.bar(CAST.steel, [x, y, -0.9], [x, y - 0.04, 1.5], 0.11);
        }
        p.box('straw', 0.9, 0.34, 0.6, 0, 0.78, -0.45);
      });
      pivot(g, 'rag', 0, 1.1, 1.52, (p) => p.box(CAST.warn, 0.55, 0.5, 0.04, 0, -0.24, 0));
      blinkers(g, [[-0.6, 0.9, 0.5], [0.6, 0.9, 0.5]], 0.1);
      g.userData.size = VEHICLE_SIZES.auto;
      return g;
    },
    (g) => {
      const rag = part(g, 'rag');
      const lamps = blinking(g);
      return (t) => {
        lamps(t);
        rag.rotation.x = Math.sin(t * 5) * 0.4;
      };
    },
  );
}

/** A flat cart on two big wheels, pushed by one person walking behind. */
export function makePushcart(): Group {
  return actor(
    'pushcart',
    () => {
      const p = new Parts();
      for (const s of [-1, 1]) {
        p.ring('brown', 0.46, 0.04, place(s * 0.62, 0.5, -0.9, 0, Math.PI / 2), 14);
        for (const a of [0, Math.PI / 3, -Math.PI / 3]) p.box('brown', 0.04, 0.9, 0.04, s * 0.62, 0.5, -0.9, a);
        p.bar('brown', [s * 0.45, 0.8, -1.8], [s * 0.45, 0.95, 0.35], 0.07);
      }
      p.box('wood', 1.1, 0.1, 1.8, 0, 0.82, -0.95);
      p.box('straw', 0.95, 0.4, 0.7, 0, 1.08, -1.3);
      p.box('straw', 0.8, 0.36, 0.6, 0, 1.44, -1.25, 0, 0.2);
      p.box('leafLight', 0.9, 0.3, 0.55, 0, 1.03, -0.55);
      const g = p.group('pushcart');
      const person = makeWalker({ height: 1.68, skin: 'skinDeep', hair: 'hair', top: 'shirtPink', bottom: 'mundu', wrap: true }, [-1, 1]);
      person.position.z = 0.72;
      pivot(person, 'arms', 0, 0, 0, (a) => {
        for (const s of [-1, 1]) {
          a.bar('shirtPink', [s * 0.2, 1.4, 0], [s * 0.34, 1.14, -0.14], 0.085);
          a.bar('skin', [s * 0.34, 1.14, -0.14], [s * 0.45, 0.96, -0.38], 0.065);
        }
      });
      g.add(person);
      g.userData.size = CAST_SIZES.pushcart;
      return g;
    },
    (g) => {
      const [left, right] = part(g, 'walker').children.filter((c) => c.name === 'leg');
      return (t) => {
        const swing = Math.sin(t * 4) * 0.34;
        left!.rotation.x = swing;
        right!.rotation.x = -swing;
      };
    },
  );
}

/** Left on the carriageway: stones behind the wheels, branches as a warning, hazard lamps on. */
export function makeParkedLorry(): Group {
  const { width, rear } = VEHICLE_SIZES.lorry;
  return actor(
    'parkedLorry',
    () => {
      const g = makeTrafficLorry('maroon');
      fuse(g.children[0]!, (p) => {
        for (const s of [-1, 1]) {
          p.ball(CAST.stone, 0.24, s * 0.98, 0.17, 0.66, [1.2, 0.8, 1]);
          p.ball(CAST.stone, 0.2, s * 0.6, 0.12, rear + 1.3, [1.3, 0.8, 1]);
        }
        for (const [x, z] of [[-0.7, rear + 2.2], [0.1, rear + 2.6]] as const) {
          p.bar('wood', [x, 0, z], [x + 0.1, 0.55, z], 0.07);
          for (let i = 0; i < 3; i++) p.ball(CAST.leaf, 0.24, x + 0.1 + (i - 1) * 0.2, 0.55 + (i % 2) * 0.18, z, [1.1, 0.8, 0.8]);
        }
      });
      blinkers(g, [[-width / 2 + 0.2, 1.2, rear + 0.04], [width / 2 - 0.2, 1.2, rear + 0.04]], 0.22);
      g.userData.size = VEHICLE_SIZES.lorry;
      return g;
    },
    blinking,
  );
}
