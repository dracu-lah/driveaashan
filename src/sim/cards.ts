/**
 * Cards. A card names one act, never a
 * person. It explains; it never costs a wait, a loss or a star.
 */
import type { DoubleStopCause, Mistake, RuleType, StarCheck } from './types.ts';

/** No white card: nothing in the game has the instructor warn late or wrongly. */
export const CARDS = ['yellow', 'red', 'green', 'blue'] as const;
export type CardColor = (typeof CARDS)[number];

export const ACTS = [
  'speed', 'brake', 'left', 'look', 'signal', 'horn', 'gap', 'room', 'wait', 'stopping', 'parking', 'hump', 'road', 'control', 'walkers', 'lights',
] as const;
export type Act = (typeof ACTS)[number];

/** The latest card for each act, and nothing else: no counts and no history. */
export type Glovebox = Partial<Record<Act, CardColor>>;

export const ACT_OF_RULE: Record<RuleType, Act> = {
  tooFast: 'speed',
  rolledBack: 'control',
  wheelsWrong: 'parking',
  speedUpAfterHorn: 'speed',
  zoneSpeed: 'speed',
  busSpeed: 'speed',
  reverseSpeed: 'speed',
  overCentre: 'left',
  rightHalf: 'left',
  passedIntoOncoming: 'left',
  offRoad: 'road',
  outsidePath: 'road',
  droveIntoNarrow: 'road',
  swerve: 'brake',
  harshBraking: 'brake',
  roughRide: 'brake',
  lowAir: 'brake',
  brakesFaded: 'brake',
  noHoldSpeed: 'speed',
  contact: 'room',
  movedIntoRoadUser: 'look',
  noLook: 'look',
  noShoulderLook: 'look',
  joinedWithoutLook: 'look',
  reversedWithoutLook: 'look',
  satInBlindSpot: 'look',
  signalBeforeLook: 'signal',
  noShortHorn: 'horn',
  hornOveruse: 'horn',
  hornToPush: 'horn',
  hornAtWalker: 'horn',
  wentFirst: 'wait',
  joinedInFront: 'wait',
  reversedToward: 'wait',
  stoppedWithoutNeed: 'stopping',
  missedStopBox: 'stopping',
  stopTooFar: 'stopping',
  blockedPlace: 'parking',
  notInBay: 'parking',
  doorOpenMoving: 'parking',
  tooClose: 'gap',
  rearCut: 'gap',
  wheelLift: 'speed',
  stalled: 'control',
  humpSpeed: 'hump',
  brakingOnHump: 'hump',
  wentRoundHump: 'hump',
  potholeSpeed: 'road',
  swervedRoundPothole: 'road',
  gripLost: 'control',
  footDown: 'control',
  walkerNotGivenWay: 'walkers',
  lowGate: 'road',
  madeThemBrake: 'wait',
  junctionSpeed: 'stopping',
  ranLine: 'stopping',
  stoppedOnCrossing: 'stopping',
  overtookWrong: 'gap',
  outOfLane: 'left',
  turnSignal: 'signal',
  passSignal: 'signal',
  reversedTooFar: 'road',
  spedUpWhilePassed: 'speed',
  highBeamAtOthers: 'lights',
  wrongArm: 'road',
};

export const ACT_OF_HABIT: Record<StarCheck['type'], Act> = {
  brakingDoneBefore: 'speed',
  atMostVSafe: 'speed',
  speedAtMost: 'speed',
  keptLeft: 'left',
  noHornOveruse: 'horn',
  lookedBefore: 'look',
  signalAfterMirror: 'signal',
  signalled: 'signal',
  stoppedInBox: 'stopping',
  noHarshBraking: 'brake',
  stoppedForActor: 'wait',
  noBrakeOnHump: 'hump',
  noRollBack: 'control',
  feetUp: 'control',
  parkedTrue: 'parking',
  parkedWheels: 'parking',
};

export const ACT_OF_CAUSE: Record<DoubleStopCause, Act> = {
  overCentreLine: 'left',
  tooFast: 'speed',
  noLook: 'look',
  followedTooClose: 'gap',
  droveAtStanding: 'stopping',
  didNotSlow: 'speed',
  reversed: 'look',
};

/** A mistake that ends the attempt is red; one that is only noted is yellow. */
export const cardFor = (mistake: Pick<Mistake, 'result'>): CardColor => (mistake.result === 'rewind' ? 'red' : 'yellow');

/** Acts done cleanly: a yellow or red for one of them turns green. */
export function mend(box: Glovebox, clean: Iterable<Act>): Act[] {
  const mended: Act[] = [];
  for (const act of clean) {
    if (box[act] !== 'yellow' && box[act] !== 'red') continue;
    box[act] = 'green';
    mended.push(act);
  }
  return mended;
}
