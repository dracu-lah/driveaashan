/**
 * Hands and feet of an auto-rickshaw: the clutch lever and twist grip on the
 * left with the gear it is on, the throttle on the right, and one foot brake.
 * 2 draw calls.
 */
import { Color, Scene } from 'three';
import type { GearControl } from '../../sim/types.ts';
import type { CoachPose } from '../../sim/vehicle/coach.ts';
import { type ControlsView, figure, type RideState } from '../player/controlsView.ts';
import { arm, box, flat, grip, hand, handLever, INK, PANEL, panelCamera, pedal, type Piece, Rig, shoe, span } from '../player/limbs.ts';

const HAND = { left: { x: 40, y: 60 }, right: { x: 134, y: 66 } };
const PEDAL = { x: 100, y: 30, travel: 12 };
const GEAR = { x: 10, dx: 15, y: 94 };
const LEVER = { rest: 0.14, travel: 0.34 };

export function createAutoControls(control: GearControl): ControlsView {
  const gears = control.up.length + 2;
  const at = (gear: number): number => GEAR.x + gear * GEAR.dx;
  const rig = new Rig();
  rig.piece([
    box(INK.floor, PANEL.width, 2, 2, PANEL.width / 2, 82, -30),
    box(INK.floor, 70, 14, 2, PEDAL.x, 8, -30),
  ]);
  const figures = Array.from({ length: gears }, (_, gear) => rig.piece(figure(gear, at(gear), GEAR.y), `gear${gear}`));
  const marker = rig.piece([flat(INK.amber, 11, 2.5, 0, 0, 0)], 'marker');

  function arrangeHand(side: 'left' | 'right') {
    const s = side === 'left' ? 1 : -1;
    const { x, y } = HAND[side];
    const bar = rig.piece(grip(34, side), `${side}Grip`);
    const forearm = rig.piece(arm());
    const lever = side === 'left' ? rig.piece(handLever(-46), 'leftLever') : null;
    const palm = rig.piece(hand(side), `${side}Hand`);
    bar.bone.position.set(x, y, 0);
    lever?.bone.position.set(x + 23, y + 13, 4);
    return { s, x, y, forearm, lever, palm };
  }
  const left = arrangeHand('left');
  const right = arrangeHand('right');
  const throttle = rig.piece([flat(INK.amber, 5, 1, 0, 0.5, 0)], 'throttle');
  const brakePad = rig.piece(pedal({ width: 26, height: 18 }), 'brakePad');
  const foot = rig.piece(shoe('right'), 'rightFoot');
  const arrow = rig.piece([
    box(INK.paper, 4, 8, 3, 0, 4, 0),
    box(INK.paper, 10, 3.5, 3, -3, -1, 0, -0.75),
    box(INK.paper, 10, 3.5, 3, 3, -1, 0, 0.75),
  ], 'arrow');
  const scene = new Scene();
  scene.background = new Color(PANEL.colour);
  scene.add(rig.build());

  const working = (piece: Piece, on: boolean): void => piece.tint(on ? INK.amber : undefined);

  function moveHand(h: typeof left, twist: number, dim: boolean): void {
    const y = h.y - twist;
    h.palm.bone.position.set(h.x, y, 0);
    h.palm.bone.rotation.x = twist * 0.12;
    h.palm.tint(dim ? INK.dim : undefined);
    span(h.forearm, h.x + h.s * 26, y - 26, h.x + h.s * 4, y - 9, 10);
  }

  function update(pose: CoachPose, ride?: RideState): void {
    const gas = ride?.throttle ?? pose.rightHand.press;
    const brake = ride?.rear ?? pose.rightFoot.press;
    const { from, to, row } = pose.lever;
    const twisting = pose.part === 'gear';
    const squeezing = pose.leftHand.lit && !twisting;
    const braking = brake > 0.04;
    const busy = pose.leftHand.lit || braking;

    left.lever!.bone.rotation.z = -(LEVER.rest - LEVER.travel * pose.clutch);
    working(left.lever!, pose.clutch > 0.04);
    moveHand(left, row * 3, busy && !pose.leftHand.lit);
    moveHand(right, gas * 4, busy);
    throttle.bone.position.set(right.x + 24, right.y - 22, 6);
    throttle.bone.scale.y = gas * 34;
    figures.forEach((piece, gear) => piece.tint(twisting && gear === to ? INK.amber : undefined));
    marker.bone.position.set(at(Math.max(0, row)), GEAR.y - 9, 4);

    const y = PEDAL.y - brake * PEDAL.travel;
    brakePad.bone.position.set(PEDAL.x, y, 0);
    working(brakePad, braking);
    foot.bone.position.set(PEDAL.x, y, 0);
    foot.tint(pose.leftHand.lit ? INK.dim : undefined);

    arrow.bone.position.set(HAND.left.x + 46, 66, 16);
    // Up while the lever comes back out, or towards a lower gear.
    arrow.bone.rotation.z = (squeezing && pose.lever.progress >= 1) || (twisting && to < from) ? Math.PI : 0;
    arrow.bone.scale.setScalar(pose.leftHand.lit ? 1 : 0);

    if (squeezing) rig.mark(left.lever!, left.palm);
    else if (twisting) rig.mark(left.palm);
    else if (braking) rig.mark(brakePad, foot);
    else rig.mark();
  }

  return { scene, camera: panelCamera(), update };
}
