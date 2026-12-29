/** What a level file holds. */
import type { GroundRef } from '../road/grounds.ts';
import type { TextKey, PieceId, ActorId, VehicleId, Weather, Indicator, Selector, LookTarget, View } from './base.ts';
import type { Hump, Pothole, PieceRef, Station, Pose } from './road.ts';
import type { Rule, Stars } from './rules.ts';

export type Side = 'left' | 'right' | 'bendInside' | 'bendOutside';
export type Surface = 'paved' | 'firm' | 'soft';
/**
 * What a tyre is on: the road's own surface, `wet` for paving in rain, or a
 * patch of a level. `paint` is wet paint.
 */
export type Ground = Surface | 'wet' | 'gravel' | 'paint';
export type BlockerType = 'bank' | 'wall' | 'vehicle' | 'building';
type PropType =
  | `sign.${string}`
  | 'roadMirror'
  | 'roadMirror.broken'
  | 'stopBox'
  | 'bay'
  | 'cone'
  | 'post'
  | 'parkedVan' | 'heightGate'
  | 'crossing';

export interface PieceProfile {
  /** Gaussian filter length used by the road tool. */
  smooth?: number;
  width: number;
  /** `[original s, grade in percent]`, rising positive. */
  grade: [s: number, percent: number][];
  shoulder?: { side: Side; from: number; to: number; width: number; surface: Surface }[];
  humps?: Hump[];
}

export interface Blocker {
  id: string;
  type: BlockerType;
  piece: PieceId;
  from: number;
  to: number;
  side: Side;
  /** Distance behind the road edge. */
  back: number;
  height: number;
}

export interface Prop {
  id: string;
  type: PropType;
  piece: PieceId;
  s: number;
  side: Side;
  height?: number;
  /** Pass ids in which it is present. Absent means all. */
  passes?: string[];
}

/** Exactly one key per condition. `toBend` is metres to the bend line. */
export type Condition =
  | { at: Station }
  | { toBend: number }
  | { seen: ActorId }
  /** This lamp shows green while the player stands with the front bumper in `front`. */
  | { green: string; front: Stretch }
  | { bothStopped: ActorId }
  | { clearOf: ActorId }
  /** Player stopped for this many seconds, with the front bumper in `front` if given. */
  | { stopped: number; front?: Stretch }
  /** Front bumper in the stretch, still moving, foot off the brake. */
  | { coasting: Stretch }
  /** At `judged`: the speed the front wheels had at `crossed`, km/h. */
  | { crossed: Station; judged: Station; under?: number; over?: number }
  | { look: LookTarget }
  /** Seconds since the attempt began. */
  | { after: number }
  /** The indicator shows this. */
  | { signalled: Indicator }
  | { handbrake: boolean }
  | { selector: Selector }
  /** Speed under this, km/h. */
  | { below: number }
  /** Speed over this, km/h. */
  | { above: number };

export type AfterAction =
  | 'stopAndWait'
  | 'passPlayer'
  | 'moveLeftAndPass'
  | 'reverseClear'
  | 'walkOn'
  /** Brakes and stands in its lane, without warning. */
  | 'halt'
  /** Waits until the player has stopped, flashes once, passes slowly. */
  | 'flashOnce'
  /** Makes room, and sounds the horn once while the player waits. */
  | 'hornOnceBehind'
  /** Waits for the player at a stop and gets on. */
  | 'board'
  /** Rides along and gets down when the vehicle stands at `parkedAt`. */
  | 'alight'
  /** Follows behind and backs away when the player looks back and selects R. */
  | 'makeRoom';

export type Cue = 'stopStrip' | 'off';
export type Glow = 'brake' | 'leftEdge' | 'horn' | 'mirror' | 'mirrors' | 'insideMirror' | 'leftMirror' | 'rightMirror' | 'look' | 'signal' | 'signalLeft' | 'beam' | 'gear' | 'handbrake' | 'off';

/** Exactly one kind per action; `send` also carries `go`. */
export type Action =
  | { hint: TextKey }
  | { pulseHidden: true }
  | { cue: Cue }
  | { glow: Glow }
  /** Seconds with no other sound or hint. */
  | { quiet: number }
  | { send: ActorId; go: AfterAction }
  | { view: View };

export interface Beat {
  /** About the clutch and gears: said only to a manual. */
  manualOnly?: boolean;
  when: Condition;
  do: Action[];
  /** Only after the beat before it has fired. */
  chain?: boolean;
}

interface CameraCue {
  at: Condition;
  view: View;
  lockUntil?: 'exitVisible';
}

export type ActorType = 'car' | 'scooter' | 'lorry' | 'bus' | 'auto' | 'cycle' | 'walker' | 'animal' | 'train';
export type ActorHeading = 'oncoming' | 'same' | 'crossing';

export interface ActorSpec {
  /** Which of the street-life looks of `src/render/cast/` it wears. The picture only. */
  look?: string;
  /** A follower closes up to this many metres behind the player. */
  followGap?: number;
  /** Parked at this many degrees right of its heading. */
  angle?: number;
  /** Once sent, it moves across to this lane position; one parked at an angle backs there, then straightens. */
  mergeT?: number;
  id: ActorId;
  type: ActorType;
  heading: ActorHeading;
  /** Lane position in its own driving direction. */
  t?: number;
  /** For walkers and animals, in the player's driving direction. */
  side?: Side;
  /** It first comes into view when the player is this far before the bend line (negative: past it). */
  meetAt?: { playerToBend: number; /** Also comes if the player, near the meeting point, stands this long, s. */ orStopped?: number };
  /**
   * Stands still here until a beat sends it. `reverseClear`, `flashOnce`,
   * `hornOnceBehind` and `makeRoom` also act by themselves. A `crossing` walker needs it.
   */
  parkedAt?: Station;
  /** It does not brake for the player: a driver who counts on you to make way. */
  pushes?: boolean;
  /** Room it keeps ahead of itself while it cannot pass the player, metres. */
  holdGap?: number;
  /** `makeRoom` and `hornOnceBehind`: stops this long halfway. */
  pauseSeconds?: number;
  /** Seconds after a heard horn before it replies. */
  replyToHorn?: number;
  /** False: it replies but the player cannot hear it. Default true. */
  replyAudible?: boolean;
  speedKmh?: number;
  after: AfterAction;
  /** A passenger: the vehicle's load once this one is on or off. Empty string: no load. */
  load?: string;
  /** A key of `Pass.tracks`: it drives that path. Absent: the learner's path. */
  track?: string;
  /** Who goes first against the learner. */
  order?: 'first' | 'yields';
  /** Its own stop line, on its track. */
  holdAt?: Station;
  /** The `Lamp` it obeys. */
  lamp?: string;
  /** At night: its headlights. */
  beam?: 'none' | 'high';
}

export interface Variant {
  id: string;
  weight: number;
  weather?: Weather;
  light?: 'night';
  /** Id in the vehicle's `loads`. Absent means empty. */
  load?: string;
  /** Humps that only this variant has. `s` is original, as in the road file. */
  humps?: (Hump & { piece: PieceId })[];
  actors: ActorSpec[];
}

export interface Bay {
  piece: PieceId;
  s: number;
  t: number;
  /** Degrees right of the road heading. */
  angle: number;
  width: number;
  length: number;
  /** Only its own direction counts: reversing in is asked for. */
  oneWay?: boolean;
}

export interface Pass {
  /** Speed the vehicle levels off at, km/h. */
  limitKmh?: number;
  /** The pass also ends when the front bumper stands in this stretch. */
  stopIn?: Stretch;
  /** The pass ends only when the vehicle stands in this bay, all wheels in and straight. */
  /** A practice ground built for the vehicle. It gives the start, and the pass ends when all its places are reached. */
  ground?: GroundRef;
  parkIn?: Bay;
  /** `stopIn` and `parkIn` end the pass only with the handbrake on. */
  endOnHandbrake?: boolean;
  /** The end station counts only once the vehicle has reversed. */
  afterReverse?: boolean;
  id: string;
  prompted: boolean;
  path: PieceRef[];
  start: Pose;
  restart: Pose;
  /** `line` and `exit` are stations on `piece`, measured in the pass direction. */
  bend?: PieceRef & { line: number; exit: number };
  holdOnSlope?: boolean;
  /** Air at the start and after a restart, bar. Absent means full. */
  air?: number;
  doorOpen?: boolean;
  /** The handbrake is on at the start and after a restart. */
  handbrake?: boolean;
  camera: CameraCue[];
  beats: Beat[];
  variants: Variant[];
  end: Station;
  /** A stop the pass is for, where it does not end there as with `stopIn`. */
  mustStop?: Stretch;
  /** How far ahead path help aims at most, m: tight curves such as a roundabout's need less. */
  aimFar?: number;
  /** The turn being taught: path help fades out before it and back in after it. */
  ownSteering?: Stretch;
  /** Extra restart points. A restart takes the last one behind the mistake. */
  restarts?: Pose[];
  /** Ground left of the road where leaving it and keeping left are not judged. */
  yard?: Stretch;
  /** Paths of traffic on other roads, by name. */
  tracks?: Record<string, PieceRef[]>;
  lines?: Line[];
  lamps?: Lamp[];
  /** The pass that follows, by the indicator at the end of this one. No signal is `straight`. */
  next?: { left?: string; straight?: string; right?: string };
  /** Right of centre beside or behind a slower vehicle is allowed here. */
  mayOvertake?: Stretch;
}

type LineKind = 'stop' | 'giveWay' | 'signal' | 'gate' | 'rail';

/** A line the learner comes to, `at` on the pass path. */
export interface Line {
  id: string;
  at: Station;
  kind: LineKind;
  /** Where the danger area ends. */
  clear?: Station;
  lamp?: string;
  /** `rail`: seconds to stand and check before going. */
  check?: number;
}

export type LampState = 'red' | 'amber' | 'green' | 'open' | 'warning' | 'closing' | 'shut';

/** It stands in `first` until the learner's front passes `change`, then runs through `steps`. */
export interface Lamp {
  id: string;
  kind: 'signal' | 'gate';
  first: LampState;
  change: Station;
  steps: { state: LampState; seconds: number }[];
  /** Where its post stands, if no line names it. */
  at?: Station;
}

export interface LampNow {
  id: string;
  kind: Lamp['kind'];
  state: LampState;
  /** `World.time` at which it began this state, -1 while still in `first`. */
  since: number;
}

/** Stations on one piece, measured in the pass direction. */
export interface Stretch extends PieceRef {
  from: number;
  to: number;
}

/** `vSafe` is the speed that stops within `share` of the seen distance, less `gap`. */
export interface VSafeParams {
  delay: number;
  brake: number;
  share: number;
  gap: number;
}

export interface LevelDefaults {
  vehicle: VehicleId;
  otherSpeedKmh: number;
  otherDelay: number;
  otherBrake: number;
  vSafe: VSafeParams;
  /** How far past the edge a passing road user may put its wheels, m. 0 where walls stand close. */
  verge?: number;
  /** Road users beside and behind the driver are unseen until the shoulder look. */
  blindSpots?: boolean;
  /** Top speed backwards, km/h. Absent: the same as forwards. */
  reverseKmh?: number;
}

/** A clutch drill: what counts as done. */
export interface Drill {
  goal: 'bite' | 'moveOff' | 'crawl' | 'climb' | 'hillStart';
  /** Seconds the bite must be held. */
  hold?: number;
  /** Metres to go. */
  metres?: number;
  /** Stops to make on the way. */
  stops?: number;
  maxKmh?: number;
  /** Rolling back this far or more is not good. */
  rolledCm?: number;
  /** By pass id: the handbrake is on at the start, or must not be used at all. */
  handbrake?: string[];
  footOnly?: string[];
}

export interface Level {
  schema: 1;
  id: string;
  title: TextKey;
  errand: TextKey;
  cargo: string;
  roads: PieceId[];
  /** Junction box files, loaded with the roads. */
  boxes?: string[];
  /** Values that are our own choice until an instructor confirms them. */
  unconfirmed?: string[];
  /** Pieces not listed here use the road file as it is. */
  profile: Record<PieceId, PieceProfile>;
  blockers: Blocker[];
  props: Prop[];
  /** No hint, mistake, restart or reveal here; the road edge holds the car. */
  quiet?: Stretch[];
  /** The instructor may stop both vehicles before a collision (doublestop.ts). Default off, never on two wheels. */
  doubleStop?: boolean;
  /** The last line of a clean drive, naming what the level teaches. */
  praise?: TextKey;
  /** Loose or slippery parts of the road, across its whole width. */
  patches?: (Stretch & { ground: 'wet' | 'gravel' | 'paint' })[];
  /** Broken patches of the road; `passes` absent means every pass. */
  potholes?: (Pothole & { piece: PieceId; passes?: string[] })[];
  defaults: LevelDefaults;
  /** Vehicles the level may be driven with. */
  vehicles?: VehicleId[];
  passes: Pass[];
  rules: Rule[];
  stars: Stars;
  drill?: Drill;
  /** Lines and areas the picture draws to teach with. */
  picture?: { traces?: boolean; blindAreas?: boolean };
}
