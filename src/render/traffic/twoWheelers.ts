/**
 * The player's scooter and motorcycle seen from outside, with their rider. Our
 * own unbranded shapes; sizes come from the vehicle data. The traffic scooter
 * in `cars.ts` stays one mesh. Origin: rear axle on the ground.
 */
import { Group, type Mesh } from 'three';
import type { LookTarget, PlayerState } from '../../sim/types.ts';
import { VEHICLES } from '../../sim/vehicle/index.ts';
import { type ModelColour, Parts, type Point } from '../kit.ts';

export type TwoWheelerId = 'scooter' | 'motorcycle';
type TwoWheelerState = Pick<PlayerState, 'x' | 'y' | 'z' | 'heading' | 'lean' | 'steer' | 'footDown'>;

type Point3 = [x: number, y: number, z: number];

/** Handlebar height and forward distance, and where the rider's feet rest. */
const FIT = {
  scooter: { bar: [1.02, 1.01], peg: [0.74, 0.34], seat: 0.78 },
  motorcycle: { bar: [0.92, 0.99], peg: [0.56, 0.4], seat: 0.78 },
} as const;

const HEAD_TURN: Partial<Record<LookTarget, number>> = {
  leftShoulder: 1.6, rightShoulder: -1.6, leftMirror: 0.55, rightMirror: -0.55,
};

/** A plate with a red L, facing front or back. */
function learnerPlate(p: Parts, f: number, y: number, face: 1 | -1): void {
  p.box('white', 0.16, 0.17, 0.012, 0, y, -f);
  p.box('red', 0.025, 0.11, 0.008, 0.025 * face, y, -f - 0.009 * face);
  p.box('red', 0.07, 0.025, 0.008, 0.002 * face, y - 0.042, -f - 0.009 * face);
}

function scooterBody(p: Parts, paint: ModelColour): void {
  const v = VEHICLES.scooter;
  const tail = -v.rearOverhang;
  p.wheel(v.wheelRadius, v.tyreWidth, 0, 0);
  // Wide rounded body hiding half the rear wheel, one long seat.
  p.side(paint, [[tail, 0.46], [tail + 0.02, 0.64], [-0.14, 0.74], [0.46, 0.7], [0.5, 0.28], [0.26, 0.26], [0.16, 0.46], [-0.12, 0.5]], 0.36);
  p.box('dark', 0.27, 0.07, 0.72, 0, FIT.scooter.seat - 0.02, -0.14);
  p.box(paint, 0.36, 0.07, 0.56, 0, 0.27, -0.72);
  p.side(paint, [[0.92, 0.24], [1.04, 0.24], [1.1, 0.86], [1.0, 0.88]], 0.4);
  p.bar('silver', [0.18, 0.3, 0.3], [0.18, 0.34, -0.3], 0.085);
  p.box('red', 0.16, 0.07, 0.025, 0, 0.62, -tail - 0.012);
  p.bar('silver', [-0.12, 0.72, -tail - 0.04], [0.12, 0.72, -tail - 0.04], 0.03);
  learnerPlate(p, tail + 0.01, 0.46, -1);
}

function motorcycleBody(p: Parts, paint: ModelColour): void {
  const v = VEHICLES.motorcycle;
  const tail = -v.rearOverhang;
  p.wheel(v.wheelRadius, v.tyreWidth, 0, 0);
  // Low narrow tank, long flat seat, open frame with an engine block.
  p.side(paint, [[0.3, 0.68], [0.42, 0.88], [0.72, 0.9], [0.86, 0.74], [0.6, 0.62]], 0.26);
  p.box('dark', 0.22, 0.07, 0.64, 0, FIT.motorcycle.seat - 0.03, 0);
  p.side(paint, [[tail + 0.1, 0.66], [0.3, 0.64], [0.34, 0.72], [tail + 0.14, 0.74]], 0.18);
  p.box('silver', 0.2, 0.22, 0.3, 0, 0.36, -0.58);
  p.bar('dark', [0, 0.72, -0.82], [0, 0.34, -0.62], 0.06);
  p.bar('dark', [0, 0.34, -0.5], [0, 0.3, 0], 0.07);
  p.bar('dark', [0, 0.7, -0.3], [0, 0.34, -0.5], 0.05);
  p.bar('silver', [0.15, 0.3, -0.5], [0.15, 0.34, 0.34], 0.085);
  for (const s of [-1, 1]) {
    p.bar('silver', [s * 0.04, 0.6, -0.86], [s * 0.24, 0.46, -0.78], 0.035);
    p.bar('silver', [s * 0.24, 0.46, -0.78], [s * 0.04, 0.3, -0.72], 0.035);
    p.bar('dark', [s * 0.09, 0.3, -0.02], [s * 0.09, 0.66, 0.12], 0.05);
  }
  p.side(paint, [[tail + 0.04, 0.6], ...arc(0, 0.36, v.wheelRadius + 0.04), [0.26, 0.7], [tail + 0.08, 0.7]], 0.14);
  p.bar('silver', [-0.11, 0.8, -tail - 0.02], [0.11, 0.8, -tail - 0.02], 0.03);
  p.bar('silver', [0, 0.73, 0.2], [0, 0.8, -tail - 0.02], 0.03);
  p.box('red', 0.13, 0.08, 0.025, 0, 0.66, -tail - 0.012);
  learnerPlate(p, tail + 0.03, 0.5, -1);
}

/** Over a wheel, from its rear low side to its front. */
function arc(centre: number, height: number, radius: number): Point[] {
  return [2.6, 2.1, 1.6, 1.1].map((a) => [centre + Math.cos(a) * radius, height - 0.06 + Math.sin(a) * radius]);
}

/** Fork, mudguard, bars, mirrors and front wheel, built round the steering axis. */
function front(p: Parts, id: TwoWheelerId, paint: ModelColour): void {
  const v = VEHICLES[id];
  const r = v.wheelRadius;
  const [barF, barY] = FIT[id].bar;
  const axis = barF;
  const at = (f: number) => -(f - axis);
  const nose = v.wheelbase + v.frontOverhang;
  p.wheel(r, v.tyreWidth, 0, at(v.wheelbase));
  p.side(paint, [
    [v.wheelbase - r - 0.02, 2 * r - 0.07], [v.wheelbase - 0.1, 2 * r + 0.05],
    [v.wheelbase + 0.12, 2 * r + 0.03], [nose, 2 * r - 0.08], [v.wheelbase, 2 * r - 0.01],
  ].map(([f, y]): Point => [f! - axis, y!]), 0.14);
  for (const s of [-1, 1]) {
    p.bar('silver', [s * 0.08, r, at(v.wheelbase)], [s * 0.08, barY - 0.04, at(barF + 0.02)], 0.04);
    const mx = s * (v.width / 2 - 0.05);
    p.bar('dark', [s * 0.22, barY, at(barF)], [mx, v.height - 0.04, at(barF + 0.02)], 0.022);
    p.box('dark', 0.1, 0.07, 0.03, mx, v.height - 0.035, at(barF + 0.02));
    p.box('tyre', 0.11, 0.045, 0.045, s * 0.27, barY - 0.01, at(barF - 0.04));
  }
  p.box('dark', 0.54, 0.03, 0.04, 0, barY, at(barF - 0.02));
  if (id === 'scooter') {
    p.box(paint, 0.24, 0.17, 0.16, 0, barY - 0.02, at(barF + 0.05));
    p.box('lamp', 0.14, 0.07, 0.02, 0, barY - 0.01, at(barF + 0.14));
    learnerPlate(p, barF - axis + 0.15, 0.72, 1);
  } else {
    p.box(paint, 0.22, 0.2, 0.14, 0, barY - 0.1, at(barF + 0.12));
    p.box('lamp', 0.13, 0.11, 0.02, 0, barY - 0.1, at(barF + 0.2));
    learnerPlate(p, barF - axis + 0.22, 0.7, 1);
  }
}

/** Upright back, elbows bent, hands on the grips. The head and left leg are separate. */
function torso(p: Parts, id: TwoWheelerId): void {
  const { bar, peg, seat } = FIT[id];
  const eye = VEHICLES[id].eye;
  const hip: Point3 = [0, seat + 0.07, -0.14];
  const neck: Point3 = [0, eye.height - 0.19, -(eye.ahead - 0.12)];
  p.bar('shirtSky', hip, neck, 0.28);
  p.box('dark', 0.3, 0.12, 0.22, 0, seat + 0.07, -0.16);
  for (const s of [-1, 1]) {
    const shoulder: Point3 = [s * 0.18, neck[1] - 0.04, neck[2]];
    const elbow: Point3 = [s * 0.29, bar[1] + 0.08, -(bar[0] - 0.33)];
    const grip: Point3 = [s * 0.27, bar[1] + 0.01, -(bar[0] - 0.05)];
    p.bar('shirtSky', shoulder, elbow, 0.09);
    p.bar('skin', elbow, grip, 0.07);
    p.ball('brown', 0.05, ...grip);
  }
  leg(p, 1, seat, [0.15, peg[1], -peg[0]]);
}

/** Thigh, shin and closed shoe down to `foot`. */
function leg(
  p: Parts,
  s: 1 | -1,
  seat: number,
  foot: Point3,
  knee: Point3 = [s * (Math.abs(foot[0]) + 0.03), seat + 0.05, (foot[2] - 0.14) / 2 - 0.12],
): void {
  p.bar('dark', [s * 0.1, seat + 0.07, -0.14], knee, 0.13);
  p.bar('dark', knee, [foot[0], foot[1] + 0.07, foot[2]], 0.11);
  p.box('tyre', 0.11, 0.07, 0.22, foot[0], foot[1] + 0.035, foot[2] - 0.04);
}

/** Full helmet, visor and a fastened chin strap, built round the neck. */
function head(p: Parts): void {
  p.ball('white', 0.15, 0, 0.19, 0);
  p.box('white', 0.2, 0.08, 0.09, 0, 0.11, -0.09);
  p.box('glass', 0.22, 0.08, 0.05, 0, 0.19, -0.125);
  p.ball('skin', 0.075, 0, 0.07, -0.02);
  p.box('tyre', 0.19, 0.022, 0.035, 0, 0.055, -0.06);
  for (const s of [-1, 1]) p.bar('tyre', [s * 0.1, 0.14, -0.02], [s * 0.085, 0.055, -0.06], 0.022);
}

function mesh(name: string, build: (p: Parts) => void): Mesh {
  const p = new Parts();
  build(p);
  return p.mesh(name);
}

interface TwoWheeler {
  model: Group;
  /** `look` turns the rider's head. The picture only ever stands or leans: never a fall. */
  update(state: TwoWheelerState, look?: LookTarget | null): void;
}

/** Most lean the picture shows, radians. */
const MOST_LEAN = 0.45;
const MOST_STEER = 0.7;

/** 5 draw calls with a rider, 2 without. */
export function makeRiddenTwoWheeler(id: TwoWheelerId, paint: ModelColour = 'teal', ridden = true): TwoWheeler {
  const v = VEHICLES[id];
  const model = new Group();
  model.name = id;
  const tilt = new Group();
  model.add(tilt);
  tilt.add(mesh('body', (p) => (id === 'scooter' ? scooterBody : motorcycleBody)(p, paint)));
  const steering = new Group();
  steering.position.z = -FIT[id].bar[0];
  steering.add(mesh('front', (p) => front(p, id, paint)));
  tilt.add(steering);

  let neck: Group | undefined;
  let up: Mesh | undefined;
  let down: Mesh | undefined;
  if (ridden) {
    const { peg, seat } = FIT[id];
    tilt.add(mesh('rider', (p) => torso(p, id)));
    up = mesh('legUp', (p) => leg(p, -1, seat, [-0.15, peg[1], -peg[0]]));
    down = mesh('legDown', (p) =>
      leg(p, -1, seat, [-0.4, 0, -(peg[0] - 0.3)], [-0.31, seat * 0.64, -(peg[0] - 0.16)]),
    );
    down.visible = false;
    neck = new Group();
    neck.name = 'head';
    neck.position.set(0, v.eye.height - 0.19, -(v.eye.ahead - 0.1));
    neck.add(mesh('helmet', head));
    tilt.add(up, down, neck);
  }

  function update(state: TwoWheelerState, look: LookTarget | null = null): void {
    model.position.set(state.x, state.y, state.z);
    model.rotation.y = -state.heading;
    tilt.rotation.z = -Math.max(-MOST_LEAN, Math.min(MOST_LEAN, state.lean));
    steering.rotation.y = -Math.max(-MOST_STEER, Math.min(MOST_STEER, state.steer));
    if (neck) neck.rotation.y = (look && HEAD_TURN[look]) || 0;
    if (up && down) {
      up.visible = !state.footDown;
      down.visible = state.footDown;
    }
  }

  return { model, update };
}
