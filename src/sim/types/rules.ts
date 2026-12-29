/** The mistake rules and stars of a level. */
import type { TextKey, PieceId, ActorId, LookTarget } from './base.ts';
import type { Pose } from './road.ts';
import type { Bay, Stretch } from './level.ts';

export type RuleResult = 'none' | 'mention' | 'note' | 'rewind';
type Zone = 'bend' | 'school' | 'yard' | 'narrow' | 'crossing';

interface RuleBase {
  then: Exclude<RuleResult, 'none'>;
  text: TextKey;
  /** Pass ids in which it is active. Absent means all. */
  passes?: string[];
  /** Overrides the pass restart pose. */
  restart?: Pose;
  /** Needed before a rule with no source may rewind (`NEEDS_APPROVAL` in rules.ts). */
  approvedBy?: 'instructor';
}

/** Rule types whose numbers are all optional. Default limits are in the rules. */
export type ParamRuleType =
  | 'rightHalf'
  | 'noLook'
  | 'noShoulderLook'
  | 'signalBeforeLook'
  | 'movedIntoRoadUser'
  | 'missedStopBox'
  | 'harshBraking'
  | 'joinedInFront'
  | 'joinedWithoutLook'
  | 'tooClose'
  | 'humpSpeed'
  | 'brakingOnHump'
  | 'wentRoundHump'
  | 'potholeSpeed'
  | 'swervedRoundPothole'
  | 'zoneSpeed'
  | 'busSpeed'
  | 'droveIntoNarrow'
  | 'reversedWithoutLook'
  | 'reverseSpeed'
  | 'reversedTooFar'
  | 'reversedToward'
  | 'blockedPlace'
  | 'hornToPush'
  | 'notInBay'
  | 'walkerNotGivenWay'
  | 'passedIntoOncoming'
  | 'hornAtWalker'
  | 'gripLost'
  | 'footDown'
  | 'outsidePath'
  | 'satInBlindSpot'
  /** The front has gone under `from`, short of a gate lower than the vehicle. */
  | 'lowGate'
  | 'rearCut'
  /** The air fell to the warning or the lock pressure. */
  | 'lowAir'
  | 'brakesFaded'
  /** Faster than `kmh` in the stretch without "hold speed". */
  | 'noHoldSpeed'
  | 'wheelLift'
  | 'stalled'
  | 'roughRide'
  | 'doorOpenMoving'
  | 'stopTooFar'
  | 'rolledBack'
  | 'wheelsWrong'
  /** A road user that goes first had to brake hard for the learner. */
  | 'madeThemBrake'
  | 'junctionSpeed'
  | 'ranLine'
  | 'stoppedOnCrossing'
  | 'overtookWrong'
  /** Outside `band` at a place. */
  | 'outOfLane'
  /** Into a junction box without the indicator for `turn`. */
  | 'turnSignal'
  | 'passSignal'
  | 'spedUpWhilePassed'
  | 'highBeamAtOthers'
  /** On another arm past a box: brought back, at no cost. */
  | 'wrongArm';

export interface ParamRule extends RuleBase {
  type: ParamRuleType;
  zone?: Zone;
  piece?: PieceId;
  from?: number;
  to?: number;
  kmh?: number;
  /** Seconds the limit must be exceeded. */
  hold?: number;
  /** Seconds: look window or time gap to another road user. */
  within?: number;
  /** Metres. */
  distance?: number;
  /** Brake pedal limit, 0 to 1. */
  brakeOver?: number;
  /** `rightHalf`, `reversedWithoutLook`: noted with this text when nobody is near. */
  elseText?: TextKey;
  /** `ranLine`: the card when a train was coming over the rail line run. */
  trainText?: TextKey;
  /** `wheelsWrong`: the way the front wheels must be turned when parked. */
  turn?: 'left' | 'right';
  /** `notInBay`: the middle of the bay, and its angle right of the road, degrees. */
  bay?: Bay;
  looks?: LookTarget[];
  /** `overtookWrong`: getting past at all is caught, over the centre or not. */
  atAll?: boolean;
  actor?: ActorId;
  /** `outsidePath`: the line to be ridden on `piece`, `[s, t]` in order. `distance` is the metres allowed off it. */
  course?: [s: number, t: number][];
  /** A `Line.id` of the pass. Absent: every line it judges. */
  line?: string;
  /** `outOfLane`: the metres right of centre to stay within. */
  band?: [from: number, to: number];
}

export type Rule =
  | (RuleBase & {
      type: 'tooFast';
      from: { toBend: number };
      until: 'exitVisible';
      /** Times `vSafe`. */
      factor: number;
      hold: number;
      ifHorn?: TextKey;
      reveal?: 'sightVersusStop';
      /** The figure the hint names, and the card after it. */
      kmh?: number;
    })
  | (RuleBase & { type: 'speedUpAfterHorn'; gainKmh: number; within: number; until: 'exitVisible' })
  | (RuleBase & { type: 'overCentre'; by: number; hold: number; zone?: Zone })
  | (RuleBase & { type: 'offRoad'; by: number; farText?: TextKey; backText?: TextKey })
  | (RuleBase & { type: 'swerve'; steer: number; within: number; ofSeeing: ActorId; brakeUnder: number })
  | (RuleBase & { type: 'contact'; rearText?: TextKey; sideText?: TextKey })
  | (RuleBase & { type: 'wentFirst'; before: ActorId; moved: number })
  | (RuleBase & { type: 'hornOveruse' })
  | (RuleBase & { type: 'stoppedWithoutNeed'; zone?: Zone; seconds: number })
  | (RuleBase & { type: 'noShortHorn' })
  | ParamRule;

export type RuleType = Rule['type'];

export type StarHabit = StarCheck & {
  /** Counts only once the rule of this type is approved. */
  needs?: RuleType;
  /** Judged only on this stretch. */
  at?: Stretch;
  /** Judged only in these passes. */
  passes?: string[];
};

export type StarCheck =
  | { type: 'brakingDoneBefore'; toBend: number }
  | { type: 'keptLeft'; share: number; zone?: Zone }
  | { type: 'noHornOveruse' }
  /** Fresh looks at the start of that action. Default: moving off, or reversing if `rear` is listed. */
  | { type: 'lookedBefore'; looks: LookTarget[]; within: number; before?: 'moving' | 'braking' | 'reversing' | 'junction' }
  | { type: 'signalAfterMirror' }
  | { type: 'stoppedInBox' }
  | { type: 'noRollBack'; metres: number }
  | { type: 'parkedWheels'; turn: 'left' | 'right' }
  /** In the pass's bay: at most this far off its direction, with this room to each side line. */
  | { type: 'parkedTrue'; degrees: number; metres: number }
  | { type: 'noHarshBraking' }
  | { type: 'speedAtMost'; kmh: number; zone?: Zone; reversing?: boolean }
  | { type: 'atMostVSafe'; zone?: Zone }
  | { type: 'stoppedForActor'; actor: ActorId }
  | { type: 'noBrakeOnHump' }
  /** No foot down within `at`. */
  | { type: 'feetUp' }
  /** The indicator is on where `at` begins. */
  | { type: 'signalled' };

export interface Stars {
  safe: { passes: string[]; rewinds: number };
  careful: StarHabit[];
  /** How many of them are enough. Default: all. */
  carefulAtLeast?: number;
}
