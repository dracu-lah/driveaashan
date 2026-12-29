/**
 * The scooter and motorcycle from the rider's seat: bars, both gloved hands,
 * both mirrors, simple instruments and the front wheel edge. Draw it with the
 * driver camera. Everything sits in the lower part of the view.
 *
 * Parts are placed from the rider's eye, so both vehicles frame the road alike.
 */
import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import type { PlayerState } from '../../sim/types.ts';
import { VEHICLES } from '../../sim/vehicle/index.ts';
import { headLean } from './cameras.ts';
import { type ModelColour, Parts, place } from '../kit.ts';
import { mirrorPicture } from './mirrorPicture.ts';
import type { TwoWheelerId } from '../traffic/twoWheelers.ts';

type RiderState = Pick<PlayerState, 'x' | 'y' | 'z' | 'heading' | 'lean' | 'steer' | 'speed' | 'gear' | 'heave'>;

/** What the hands do this step, 0 to 1. `clutch` is the motorcycle's lever, `left` the scooter's brake. */
interface RiderHands {
  front: number;
  rear: number;
  clutch: number;
  throttle: number;
}

/** Below and ahead of the eye, metres. */
const BAR = { below: 0.37, ahead: 0.6 };
const MIRROR = { x: 0.37, below: 0.29, ahead: 0.66, width: 0.13, height: 0.07 };
const DIAL = { below: 0.385, ahead: 0.72, radius: 0.062, tip: -0.5 };
const LEVER_TRAVEL = 0.32;
const TOP_KMH = 80;
const MOST_STEER = 0.45;

const at = (d: number) => -d;

/** A gloved hand over a grip end with its forearm coming up from below. */
function glove(p: Parts, s: 1 | -1, grip: [number, number, number]): void {
  const [x, y, z] = grip;
  p.ball('brown', 0.04, x, y + 0.012, z, [1.3, 0.8, 1]);
  for (let i = -1; i <= 1; i++) p.box('brown', 0.02, 0.022, 0.065, x + i * 0.023, y + 0.022, z - 0.012);
  p.bar('brown', [x - s * 0.035, y, z + 0.01], [x - s * 0.06, y - 0.03, z - 0.01], 0.022);
  p.bar('shirtSky', [x + s * 0.01, y - 0.005, z + 0.035], [x + s * 0.08, y - 0.2, z + 0.24], 0.065);
}

function mesh(name: string, build: (p: Parts) => void): Mesh {
  const p = new Parts();
  build(p);
  return p.mesh(name);
}

interface RiderView {
  /** `userData.mirrors` are the two glasses, as `createMirrors` takes them. */
  cabin: Group;
  update(state: RiderState, hands: RiderHands, reducedMotion?: boolean): void;
}

/** 9 draw calls. */
export function makeRiderView(id: TwoWheelerId, paint: ModelColour = 'teal'): RiderView {
  const { eye } = VEHICLES[id];
  const cabin = new Group();
  cabin.name = 'riderView';
  const seen = new Group();
  cabin.add(seen);
  const grip = (s: number): [number, number, number] => [s * 0.29, -BAR.below, at(BAR.ahead)];

  seen.add(mesh('cowl', (p) => {
    p.box(paint, 0.16, 0.05, 0.1, 0, -0.475, at(0.75));
    if (id === 'scooter') p.side(paint, [[0.5, -0.75], [0.72, -0.5], [0.78, -0.52], [0.62, -0.78]], 0.34);
    else p.side(paint, [[0.3, -0.72], [0.4, -0.6], [0.6, -0.58], [0.66, -0.7]], 0.2);
    p.add(new PlaneGeometry(2 * DIAL.radius + 0.012, 2 * DIAL.radius), 'dark', place(0, -DIAL.below, at(DIAL.ahead), DIAL.tip));
    p.ring('silver', DIAL.radius, 0.005, place(0, -DIAL.below, at(DIAL.ahead) + 0.003, DIAL.tip), 16);
    for (const s of [-1, 1]) {
      p.bar('dark', [s * 0.19, -BAR.below, at(BAR.ahead)], [s * MIRROR.x, -MIRROR.below - 0.035, at(MIRROR.ahead + 0.01)], 0.012);
      p.box('dark', MIRROR.width + 0.022, MIRROR.height + 0.022, 0.02, s * MIRROR.x, -MIRROR.below, at(MIRROR.ahead + 0.012));
    }
  }));

  const bars = new Group();
  bars.position.z = at(0.76);
  seen.add(bars);
  const inBars = new Group();
  inBars.position.z = -bars.position.z;
  bars.add(inBars);
  inBars.add(mesh('bars', (p) => {
    p.bar('silver', [-0.2, -BAR.below, at(BAR.ahead + 0.02)], [0.2, -BAR.below, at(BAR.ahead + 0.02)], 0.028);
    p.bar('silver', [0, -BAR.below, at(BAR.ahead + 0.02)], [0, -0.45, at(0.76)], 0.045);
    for (const s of [-1, 1]) {
      p.bar('tyre', [s * 0.19, -BAR.below, at(BAR.ahead + 0.02)], [s * 0.345, -BAR.below, at(BAR.ahead - 0.01)], 0.038);
    }
    glove(p, -1, grip(-1));
    // The front wheel's top, seen past the dial.
    p.roller('tyre', 0.21, 0.12, 0, -0.61, at(1.17), 16);
    p.box(paint, 0.16, 0.022, 0.2, 0, -0.385, at(1.17));
  }));

  const lever = (s: 1 | -1): Group => {
    const pivot = new Group();
    pivot.name = s < 0 ? 'leftLever' : 'rightLever';
    pivot.position.set(s * 0.19, -BAR.below + 0.005, at(BAR.ahead + 0.075));
    pivot.add(mesh('lever', (p) => {
      p.bar('silver', [0, 0, 0], [s * 0.15, 0, 0.01], 0.018);
      p.ball('dark', 0.018, 0, 0, 0);
    }));
    inBars.add(pivot);
    return pivot;
  };
  const left = lever(-1);
  const right = lever(1);

  const twist = new Group();
  twist.name = 'throttle';
  twist.position.set(...grip(1));
  const hand = mesh('rightHand', (p) => glove(p, 1, grip(1)));
  hand.position.set(...grip(1)).negate();
  twist.add(hand);
  inBars.add(twist);

  const needle = new Group();
  needle.name = 'needle';
  needle.position.set(0, -DIAL.below, at(DIAL.ahead) + 0.008);
  needle.rotation.x = DIAL.tip;
  const pointer = mesh('pointer', (p) => p.box('red', 0.008, DIAL.radius * 0.85, 0.004, 0, DIAL.radius * 0.42, 0));
  needle.add(pointer);
  seen.add(needle);
  const neutral = mesh('neutralLamp', (p) => p.box('leafLight', 0.018, 0.012, 0.004, 0.03, -DIAL.below - 0.035, at(DIAL.ahead) + 0.012));
  seen.add(neutral);

  const places = [-1, 1].map((s) => new Vector3(s * MIRROR.x, -MIRROR.below, at(MIRROR.ahead)));
  const glasses = places.map(() => {
    const picture = mirrorPicture().scale(MIRROR.width / 2, MIRROR.height / 2, 1);
    const glass = new Mesh(picture, new MeshBasicMaterial({ vertexColors: true, fog: false }));
    cabin.add(glass);
    return glass;
  });
  cabin.userData.mirrors = { left: glasses[0], right: glasses[1] };

  const pivot = new Vector3();
  function seat(lean: number, heave: number, tip: number): void {
    seen.position.set(
      eye.right + eye.height * Math.sin(lean),
      eye.height * Math.cos(lean) + heave,
      -eye.ahead,
    );
    // The head rolls only part of the way, and the bike stays still under the eye.
    seen.rotation.z = -tip;
    glasses.forEach((glass, i) => {
      pivot.copy(places[i]!).applyQuaternion(seen.quaternion);
      glass.position.copy(seen.position).add(pivot);
      glass.quaternion.copy(seen.quaternion);
    });
  }
  // Upright first, so the mirrors know their sides before the first step.
  seat(0, 0, 0);

  function update(state: RiderState, hands: RiderHands, reducedMotion = false): void {
    cabin.position.set(state.x, state.y, state.z);
    cabin.rotation.y = -state.heading;
    seat(state.lean, state.heave, headLean(state.lean, reducedMotion));
    bars.rotation.y = -Math.max(-MOST_STEER, Math.min(MOST_STEER, state.steer));
    left.rotation.y = LEVER_TRAVEL * (id === 'scooter' ? hands.rear : hands.clutch);
    right.rotation.y = -LEVER_TRAVEL * hands.front;
    twist.rotation.x = 0.5 * hands.throttle;
    needle.rotation.z = 2.1 - 4.2 * Math.min(1, (Math.abs(state.speed) * 3.6) / TOP_KMH);
    neutral.visible = id === 'motorcycle' && state.gear === 0;
  }

  return { cabin, update };
}
