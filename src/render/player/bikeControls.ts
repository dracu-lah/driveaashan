/**
 * Hands and feet of a two-wheeler in the same panel as the car's. Motorcycle:
 * clutch lever and gear pedal on the left, front brake with throttle and rear
 * brake on the right. Scooter: both hand levers, and a foot only when it is put
 * down. 2 draw calls.
 */
import { Color, Scene } from 'three';
import type { GearControl } from '../../sim/types.ts';
import type { CoachPose } from '../../sim/vehicle/coach.ts';
import type { ControlsView, RideState } from './controlsView.ts';
import { arm, box, flat, footLever, grip, hand, handLever, INK, PANEL, panelCamera, type Piece, Rig, shoe, type Solid, span } from './limbs.ts';

type Side = 'left' | 'right';

/** Where each hand's grip is, and how big it is drawn. */
const HANDS = {
  motorcycle: { left: { x: 30, y: 78 }, right: { x: 138, y: 78 }, scale: 1 },
  scooter: { left: { x: 40, y: 68 }, right: { x: 128, y: 68 }, scale: 1.35 },
};
/** Where each foot pedal turns, its length, and the ground a foot goes down to. */
const PEDAL = { left: { x: 72, y: 16 }, right: { x: 96, y: 16 }, length: 40, turn: 0.35 };
const GROUND = 6;
const LEVER = { rest: 0.14, travel: 0.34 };

/** What a pose alone can tell, for a caller without the simulation's brakes. */
function fromPose(pose: CoachPose, stepless: boolean): RideState {
  const braking = pose.rightHand.on === 'brake';
  return {
    front: braking ? pose.rightHand.press : 0,
    rear: stepless ? pose.leftHand.press : pose.rightFoot.press,
    throttle: braking ? 0 : pose.rightHand.press,
    footDown: false,
  };
}

export function createBikeControls(control: GearControl): ControlsView {
  const stepless = control.layout === 'none';
  const places = stepless ? HANDS.scooter : HANDS.motorcycle;
  const rig = new Rig();
  const marks: Solid[] = [
    box(INK.floor, 2, 100, 2, PANEL.width / 2, 52, -30),
    ...(stepless ? [] : [box(INK.floor, PANEL.width, 2, 2, PANEL.width / 2, 46, -30)]),
  ];
  rig.piece(marks);

  function arrangeHand(side: Side) {
    const s = side === 'left' ? 1 : -1;
    const { x, y } = places[side];
    const k = places.scale;
    const bar = rig.piece(grip(34, side), `${side}Grip`);
    // Before the lever, so an outline of lever and hand leaves the stretched arm out.
    const forearm = rig.piece(arm());
    const lever = rig.piece(handLever(-s * 46), `${side}Lever`);
    const palm = rig.piece(hand(side), `${side}Hand`);
    bar.bone.position.set(x, y, 0);
    bar.bone.scale.setScalar(k);
    // The blade pivots at the inner end of the grip and lies over it.
    lever.bone.position.set(x + s * 23 * k, y + 13 * k, 4);
    lever.bone.scale.setScalar(k);
    palm.bone.scale.setScalar(k);
    return { s, x, y, k, bar, lever, forearm, palm };
  }
  const left = arrangeHand('left');
  const right = arrangeHand('right');
  const throttle = rig.piece([flat(INK.amber, 5, 1, 0, 0.5, 0)], 'throttle');

  function arrangeFoot(side: Side) {
    const s = side === 'left' ? 1 : -1;
    const lever = rig.piece(footLever(s * PEDAL.length), `${side}Pedal`);
    lever.bone.position.set(PEDAL[side].x, PEDAL[side].y, 0);
    return { s, lever, foot: rig.piece(shoe(side), `${side}Foot`) };
  }
  const gear = stepless ? null : arrangeFoot('left');
  const brake = stepless ? null : arrangeFoot('right');
  const ground = rig.piece([box(INK.paper, 56, 3, 2, 0, 0, 0)], 'ground');
  const dab = gear?.foot ?? rig.piece(shoe('left'), 'leftFoot');
  const arrow = rig.piece([
    box(INK.paper, 4, 8, 3, 0, 4, 0),
    box(INK.paper, 10, 3.5, 3, -3, -1, 0, -0.75),
    box(INK.paper, 10, 3.5, 3, 3, -1, 0, 0.75),
  ], 'arrow');
  const scene = new Scene();
  scene.background = new Color(PANEL.colour);
  scene.add(rig.build());

  function working(piece: Piece, amount: number): void {
    piece.tint(amount > 0.04 ? INK.amber : undefined);
  }

  function moveHand(h: typeof left, squeeze: number, twist: number, dim: boolean): void {
    working(h.lever, squeeze);
    h.lever.bone.rotation.z = -h.s * (LEVER.rest - LEVER.travel * squeeze);
    const x = h.x;
    const y = h.y - twist * 4;
    h.palm.bone.position.set(x, y, 0);
    // The wrist rolls back with the throttle.
    h.palm.bone.rotation.x = twist * 0.7;
    h.palm.tint(dim ? INK.dim : undefined);
    span(h.forearm, x + h.s * 26 * h.k, y - 26 * h.k, x + h.s * 4 * h.k, y - 9 * h.k, 10);
  }

  function update(pose: CoachPose, ride = fromPose(pose, stepless)): void {
    const clutch = stepless ? 0 : pose.clutch;
    const moving = pose.part === 'gear';
    const onClutch = !stepless && pose.leftHand.lit;
    const onGear = !stepless && pose.leftFoot.lit;
    const braking = ride.front > 0.04;
    const rearing = ride.rear > 0.04;
    const busy = onClutch || onGear || braking || rearing || ride.footDown;

    moveHand(left, stepless ? ride.rear : clutch, 0, busy && !(stepless ? rearing : onClutch));
    moveHand(right, ride.front, ride.throttle, busy && !braking);
    throttle.bone.position.set(right.x + 24 * right.k, right.y - 22, 6);
    throttle.bone.scale.y = ride.throttle * 34;

    if (gear && brake) {
      // -1 presses the lever down, 1 lifts it.
      const shove = moving ? pose.leftFoot.press : 0;
      gear.lever.bone.rotation.z = -shove * PEDAL.turn;
      working(gear.lever, Math.abs(shove));
      brake.lever.bone.rotation.z = -ride.rear * PEDAL.turn;
      working(brake.lever, ride.rear);
      for (const f of [gear, brake]) {
        const turn = f.lever.bone.rotation.z;
        const x = f === gear ? PEDAL.left.x : PEDAL.right.x;
        const reach = -f.s * PEDAL.length;
        f.foot.bone.position.set(x + reach * Math.cos(turn), PEDAL.left.y + reach * Math.sin(turn) + 9, 0);
        f.foot.bone.rotation.z = -f.s * 0.5;
        f.foot.tint(busy && !(f === gear ? onGear || ride.footDown : rearing) ? INK.dim : undefined);
      }
    }
    if (ride.footDown) {
      dab.bone.position.set(gear ? 16 : PANEL.width / 2 - 24, GROUND + 22, 8);
      dab.bone.rotation.z = 0;
    }
    dab.bone.scale.setScalar(gear || ride.footDown ? 1 : 0);
    ground.bone.position.set(gear ? 32 : PANEL.width / 2 - 8, GROUND, 8);
    ground.bone.scale.setScalar(ride.footDown ? 1 : 0);
    ground.tint(INK.amber);

    arrow.bone.position.set(onClutch ? places.left.x + 46 : 20, onClutch ? 90 : 34, 16);
    arrow.bone.rotation.z = onGear && pose.leftFoot.press > 0 ? Math.PI : 0;
    arrow.bone.scale.setScalar(onClutch || onGear ? 1 : 0);

    if (onClutch) rig.mark(left.lever, left.palm);
    else if (onGear && gear) rig.mark(gear.lever, gear.foot);
    else if (braking) rig.mark(right.lever, right.palm);
    else if (ride.footDown) rig.mark(dab);
    else if (rearing) {
      if (brake) rig.mark(brake.lever, brake.foot);
      else rig.mark(left.lever, left.palm);
    } else rig.mark();
  }

  return { scene, camera: panelCamera(), update };
}
