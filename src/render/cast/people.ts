/** People on foot or in a chair. Each faces -z with its feet on the ground. */
import { CylinderGeometry, Group, InstancedMesh, Matrix4, type Mesh, Vector3 } from 'three';
import { addSeated } from '../landmarks/figures.ts';
import { material, type ModelColour, Parts, place } from '../kit.ts';
import { type Look, makeWalker } from '../traffic/people.ts';
import { CAST } from './colours.ts';
import { actor, chain, fuse, glow, part, pivot, type Step } from './rig.ts';

const WALK = 6;

type P3 = [number, number, number];

/** One posed arm. `elbow` and `hand` are measured from the shoulder; `hold` adds what the hand holds. */
interface Pose {
  look: Look;
  side: -1 | 1;
  elbow: P3;
  hand: P3;
  sleeve?: ModelColour;
  hold?: (p: Parts, hand: P3) => void;
}

function arm(person: Group, pose: Pose): Mesh {
  const k = pose.look.height / 1.7;
  return pivot(person, pose.side < 0 ? 'armL' : 'armR', pose.side * 0.21 * k, 1.42 * k, 0, (p) => {
    chain(p, pose.sleeve ?? pose.look.top, 0.09 * k, [0, 0, 0], pose.elbow);
    chain(p, pose.sleeve ?? 'skin', 0.07 * k, pose.elbow, pose.hand);
    pose.hold?.(p, pose.hand);
  });
}

function posed(look: Look, poses: Omit<Pose, 'look'>[]): Group {
  const person = makeWalker(look, poses.map((pose) => pose.side));
  for (const pose of poses) arm(person, { look, ...pose });
  return person;
}

/** Legs of a walker by its parts: body first, then the two legs. */
function legs(person: Group, stride = 0.42): Step {
  const [left, right] = person.children.filter((c) => c.name === 'leg');
  return (t) => {
    const swing = Math.sin(t * WALK) * stride;
    left!.rotation.x = swing;
    right!.rotation.x = -swing;
  };
}

const PUPIL: Look = { height: 1.3, skin: 'skin', hair: 'hair', top: CAST.uniform, bottom: CAST.uniformLower, wrap: false };

/** Three children in one group, walking in a loose file: 3 draws for any number. */
export function makeSchoolChildren(): Group {
  const at: [x: number, z: number, size: number][] = [[-0.55, 0.1, 1], [0.05, -0.15, 0.9], [0.62, 0.25, 1.08]];
  const group = actor('pupils', () => {
    const one = makeWalker(PUPIL);
    const p = new Parts();
    p.model((one.children[0] as Mesh).geometry, new Matrix4());
    p.box(CAST.satchel, 0.32, 0.38, 0.2, 0, 0.93, 0.21);
    const g = new Group();
    g.name = 'pupils';
    for (const [name, mesh] of [['body', p.mesh('body')], ['legL', one.children[1] as Mesh], ['legR', one.children[2] as Mesh]] as const) {
      const many = new InstancedMesh(mesh.geometry, material, at.length);
      many.name = name;
      many.userData.home = [mesh.position.x, mesh.position.y];
      g.add(many);
    }
    return g;
  });
  // A clone of an instanced mesh keeps its own matrices.
  const meshes = group.children as InstancedMesh[];
  const matrix = new Matrix4();
  const scale = new Vector3();
  const step: Step = (t) => {
    at.forEach(([x, z, size], i) => {
      meshes.forEach((mesh, which) => {
        const [dx, dy] = mesh.userData.home as [number, number];
        const swing = which === 0 ? 0 : Math.sin(t * WALK + i * 2) * 0.42 * (which === 1 ? 1 : -1);
        matrix.makeRotationX(swing).scale(scale.setScalar(size));
        matrix.setPosition(x + dx * size, dy * size, z);
        mesh.setMatrixAt(i, matrix);
      });
    });
    for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
  };
  step(0);
  for (const mesh of meshes) {
    mesh.computeBoundingSphere();
    mesh.boundingSphere!.radius += 0.5;
  }
  group.userData.step = step;
  return group;
}

const HELPER: Look = { height: 1.66, skin: 'skinDeep', hair: 'hair', top: CAST.uniform, bottom: 'dark', wrap: false };

/** Holds a round stop board on a pole, high and towards the road. */
export function makeCrossingHelper(): Group {
  return actor(
    'helper',
    () => {
      const g = posed(HELPER, [
        {
          side: 1,
          elbow: [0.22, -0.12, -0.08],
          hand: [0.38, 0.1, -0.16],
          hold: (p, h) => {
            p.bar(CAST.steel, [h[0], h[1] - 0.5, h[2]], [h[0], h[1] + 0.62, h[2]], 0.045);
            const y = h[1] + 0.9;
            p.add(disc(0.34), CAST.warn, discAt(h[0], y, h[2]));
            p.box(CAST.warnStripe, 0.44, 0.11, 0.07, h[0], y, h[2]);
          },
        },
      ]);
      fuse(g.children[0]!, (p) => vest(p, 1));
      return g;
    },
    (g) => {
      const held = part(g, 'armR');
      return (t) => {
        held.rotation.z = Math.sin(t * 2.2) * 0.07;
      };
    },
  );
}

const ELDER: Look = { height: 1.6, skin: 'skin', hair: 'greyHair', top: 'cream', bottom: 'mundu', wrap: true };

export function makeUmbrellaElder(): Group {
  return actor(
    'elder',
    () =>
      posed(ELDER, [
        {
          side: 1,
          elbow: [0.06, -0.24, -0.12],
          hand: [-0.12, -0.08, -0.22],
          hold: (p, h) => {
            p.bar('wire', h, [h[0] - 0.02, h[1] + 0.68, h[2] + 0.12], 0.03);
            p.post(CAST.dark, 0.02, 0.68, 0.28, h[0] - 0.02, h[1] + 0.74, h[2] + 0.12, 8);
            p.post(CAST.dark, 0.012, 0.012, 0.14, h[0] - 0.02, h[1] + 0.93, h[2] + 0.12, 4);
          },
        },
      ]),
    (g) => {
      const walk = legs(g, 0.22);
      const held = part(g, 'armR');
      return (t) => {
        walk(t * 0.6);
        held.rotation.z = Math.sin(t * 1.7) * 0.05;
      };
    },
  );
}

const PHONER: Look = { height: 1.72, skin: 'skinDeep', hair: 'hair', top: 'plum', bottom: 'dark', wrap: false, bag: true };

/** Walks with the phone held up, looking at it and not at the road. */
export function makePhoneWalker(): Group {
  return actor(
    'phoner',
    () => {
      const g = posed(PHONER, [{ side: 1, elbow: [0.05, -0.26, -0.08], hand: [-0.16, -0.02, -0.3] }]);
      // Larger than a real one, dark round a lit face: it must be seen at 40 m.
      fuse(g.children[0]!, (p) => p.box('signBlack', 0.34, 0.48, 0.03, 0.05, 1.46, -0.33, -0.3));
      glow(g, 'screen', (p) => p.box('white', 0.24, 0.36, 0.055, 0.05, 1.46, -0.33, -0.3));
      return g;
    },
    (g) => {
      const walk = legs(g, 0.3);
      return (t) => {
        walk(t * 0.8);
        g.children[0]!.rotation.x = -0.05;
      };
    },
  );
}

function disc(radius: number) {
  return new CylinderGeometry(radius, radius, 0.05, 12);
}

function discAt(x: number, y: number, z: number) {
  return place(x, y, z, Math.PI / 2);
}

function vest(p: Parts, k: number): void {
  p.post(CAST.hiVis, 0.225 * k, 0.175 * k, 0.4 * k, 0, 1.2 * k, 0, 6);
  p.post(CAST.warnStripe, 0.212 * k, 0.205 * k, 0.05 * k, 0, 1.18 * k, 0, 6);
}

const OFFICER: Look = { height: 1.75, skin: 'skin', hair: 'hair', top: CAST.khaki, bottom: CAST.khaki, wrap: false };

/** Khaki uniform, peaked cap, long white gloves. One arm holds, the other waves on. */
export function makeTrafficPolice(): Group {
  return actor(
    'police',
    () => {
      // White over-sleeves and gloves, so the signal reads from far away.
      const gloved = (p: Parts, h: P3) => p.box(CAST.glove, 0.15, 0.22, 0.07, h[0], h[1], h[2]);
      const g = posed(OFFICER, [
        { side: -1, elbow: [-0.34, 0, 0], hand: [-0.68, 0.03, 0], sleeve: CAST.glove, hold: gloved },
        { side: 1, elbow: [0.3, 0.02, -0.04], hand: [0.36, 0.38, -0.08], sleeve: CAST.glove, hold: gloved },
      ]);
      fuse(g.children[0]!, (p) => {
        p.post(CAST.khaki, 0.19, 0.15, 0.11, 0, 1.8, 0, 8);
        p.post(CAST.warn, 0.133, 0.133, 0.035, 0, 1.745, 0, 8);
        p.box(CAST.dark, 0.2, 0.025, 0.1, 0, 1.73, -0.14);
        p.box(CAST.glove, 0.34, 0.08, 0.23, 0, 0.98, 0);
      });
      return g;
    },
    (g) => {
      const wave = part(g, 'armR');
      return (t) => {
        wave.rotation.z = Math.max(0, Math.sin(t * 3)) * 0.5;
      };
    },
  );
}

const DIGGER: Look = { height: 1.7, skin: 'skinDeep', hair: 'hair', top: 'maroon', bottom: 'dark', wrap: false };

export function makeRoadWorker(): Group {
  return actor(
    'worker',
    () => {
      const g = posed(DIGGER, [
        {
          side: 1,
          elbow: [0.04, -0.28, -0.14],
          hand: [-0.14, -0.4, -0.36],
          hold: (p, h) => {
            p.bar('wood', [h[0] + 0.1, h[1] + 0.3, h[2] + 0.2], [h[0] - 0.14, h[1] - 0.72, h[2] - 0.34], 0.045);
            p.box(CAST.steel, 0.24, 0.05, 0.3, h[0] - 0.16, h[1] - 0.8, h[2] - 0.42, 0.5);
          },
        },
      ]);
      fuse(g.children[0]!, (p) => {
        vest(p, 1);
        p.ball(CAST.hiVis, 0.17, 0, 1.7, 0, [1, 0.75, 1]);
        p.post(CAST.hiVis, 0.18, 0.18, 0.03, 0, 1.68, 0, 8);
        p.post(CAST.soil, 0.05, 0.55, 0.35, 0.75, 0.17, -0.35, 7);
      });
      return g;
    },
    (g) => {
      const dig = part(g, 'armR');
      return (t) => {
        dig.rotation.x = Math.sin(t * 3.2) * 0.3;
      };
    },
  );
}

const CARRIER: Look = { height: 1.68, skin: 'skinDeep', hair: 'hair', top: 'shirtSky', bottom: 'mundu', wrap: true };

/** A big sack on the head, held with both hands. */
export function makeHeadLoad(): Group {
  return actor(
    'headload',
    () => {
      const g = posed(CARRIER, [
        { side: -1, elbow: [-0.2, 0.08, 0], hand: [-0.08, 0.36, 0] },
        { side: 1, elbow: [0.2, 0.08, 0], hand: [0.08, 0.36, 0] },
      ]);
      pivot(g, 'load', 0, 1.9, 0, (p) => {
        p.box('straw', 0.8, 0.3, 0.55, 0, 0, 0);
        p.ball('straw', 0.3, 0, 0.1, 0, [1.25, 0.8, 0.9]);
        for (const x of [-0.24, 0.24]) p.box('brown', 0.035, 0.34, 0.58, x, 0, 0);
      });
      return g;
    },
    (g) => {
      const walk = legs(g, 0.28);
      const load = part(g, 'load');
      return (t) => {
        walk(t * 0.75);
        load.rotation.z = Math.sin(t * WALK * 0.75) * 0.03;
      };
    },
  );
}

/** A person in a wheelchair, moving along the edge of the road. */
export function makeWheelchairUser(): Group {
  const R = 0.34;
  return actor(
    'wheelchair',
    () => {
      const p = new Parts();
      addSeated(p, 0, -0.1, 0.5, 'shirtLeaf', 'dark', 'hair');
      p.box(CAST.dark, 0.46, 0.05, 0.44, 0, 0.5, -0.06);
      p.box(CAST.dark, 0.46, 0.5, 0.05, 0, 0.78, -0.3);
      for (const s of [-1, 1]) {
        chain(p, CAST.steel, 0.035, [s * 0.24, 0.98, -0.36], [s * 0.24, 0.98, -0.28], [s * 0.24, 0.5, -0.26], [s * 0.24, 0.5, 0.24], [s * 0.17, 0.08, 0.4]);
        p.roller('tyre', 0.08, 0.05, s * 0.2, 0.08, 0.34, 8);
        p.box(CAST.dark, 0.16, 0.03, 0.16, s * 0.11, 0.02, 0.42);
      }
      const g = p.group('wheelchair');
      (g.children[0] as Mesh).geometry.rotateY(Math.PI);
      for (const s of [-1, 1]) {
        pivot(g, s < 0 ? 'wheelL' : 'wheelR', s * 0.3, R, 0.08, (w) => {
          w.ring('tyre', R - 0.02, 0.028, place(0, 0, 0, 0, Math.PI / 2), 14);
          w.ring(CAST.steel, R - 0.09, 0.012, place(s * 0.04, 0, 0, 0, Math.PI / 2), 14);
          for (const a of [0, Math.PI / 3, -Math.PI / 3]) w.box(CAST.steel, 0.02, 2 * R - 0.08, 0.02, 0, 0, 0, a);
        });
      }
      return g;
    },
    (g) => {
      const wheels = [part(g, 'wheelL'), part(g, 'wheelR')];
      return (t) => {
        for (const wheel of wheels) wheel.rotation.x = -t * 2.5;
      };
    },
  );
}
