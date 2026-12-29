/**
 * The shape of a level file: `Level` of src/sim/types.ts, with no other keys.
 * The assertion at the end fails `npm run typecheck` when the two drift apart.
 */
import * as v from 'valibot';
import type { Level, ParamRuleType, Pass, Rule } from '../../src/sim/types.ts';

const object = <const E extends v.ObjectEntries>(entries: E) =>
  v.strictObject(entries, (issue) => {
    if (issue.expected === 'never') return `unknown key; allowed: ${Object.keys(entries).join(', ')}`;
    return issue.expected === 'Object' ? `must be an object, not ${issue.received}` : 'is missing';
  });

/** An object with exactly one of these keys, such as a condition or an action. */
function oneOf<const K extends Record<string, v.GenericSchema>>(kinds: K) {
  const names = Object.keys(kinds);
  return v.lazy((input) => {
    const found = names.filter((name) => typeof input === 'object' && input !== null && name in input);
    const schema = found.length === 1 ? kinds[found[0]] : v.custom(() => false, `needs exactly one of: ${names.join(', ')}`);
    return schema as K[keyof K];
  });
}

const text = v.pipe(v.string(), v.nonEmpty('must not be empty'));
const number = v.pipe(v.number(), v.finite());
const positive = v.pipe(number, v.gtValue(0, 'must be over 0'));
const flag = v.boolean();
const list = <S extends v.GenericSchema>(item: S) => v.array(item);
const some = <S extends v.GenericSchema>(item: S) => v.pipe(v.array(item), v.minLength(1, 'must not be empty'));

const side = v.picklist(['left', 'right', 'bendInside', 'bendOutside']);
const look = v.picklist(['insideMirror', 'leftMirror', 'rightMirror', 'leftShoulder', 'rightShoulder', 'rear', 'roadMirror']);
const view = v.picklist(['tilted', 'driver', 'top', 'reveal', 'reverse', 'valley']);
const indicator = v.picklist(['off', 'left', 'right']);
const selector = v.picklist(['D', 'N', 'R', 'P']);
const line = v.picklist(['stop', 'giveWay', 'signal', 'gate', 'rail']);
const lampState = v.picklist(['red', 'amber', 'green', 'open', 'warning', 'closing', 'shut']);
const zone = v.picklist(['bend', 'school', 'yard', 'narrow', 'crossing']);

const ref = { piece: text, rev: v.optional(flag) };
const station = object({ ...ref, s: number });
const pose = object({ ...ref, s: number, t: number, kmh: v.pipe(number, v.minValue(0)), angle: v.optional(number), onceStood: v.optional(flag) });
const stretch = object({ ...ref, from: number, to: number });

const bay = object({
  piece: text, s: number, t: number, angle: number, width: positive, length: positive, oneWay: v.optional(v.boolean()),
});

const condition = oneOf({
  at: object({ at: station }),
  toBend: object({ toBend: number }),
  seen: object({ seen: text }),
  green: object({ green: text, front: stretch }),
  bothStopped: object({ bothStopped: text }),
  clearOf: object({ clearOf: text }),
  stopped: object({ stopped: positive, front: v.optional(stretch) }),
  coasting: object({ coasting: stretch }),
  crossed: object({ crossed: station, judged: station, under: v.optional(positive), over: v.optional(positive) }),
  look: object({ look }),
  after: object({ after: number }),
  signalled: object({ signalled: indicator }),
  handbrake: object({ handbrake: flag }),
  selector: object({ selector }),
  above: object({ above: positive }),
  below: object({ below: positive }),
});

const after = v.picklist([
  'stopAndWait', 'passPlayer', 'moveLeftAndPass', 'reverseClear', 'walkOn', 'halt', 'flashOnce', 'hornOnceBehind', 'makeRoom', 'board', 'alight',
]);
const action = oneOf({
  hint: object({ hint: text }),
  pulseHidden: object({ pulseHidden: v.literal(true) }),
  cue: object({ cue: v.picklist(['stopStrip', 'off']) }),
  glow: object({ glow: v.picklist(['brake', 'leftEdge', 'horn', 'mirror', 'mirrors', 'insideMirror', 'leftMirror', 'rightMirror', 'look', 'signal', 'signalLeft', 'beam', 'gear', 'handbrake', 'off']) }),
  quiet: object({ quiet: positive }),
  send: object({ send: text, go: after }),
  view: object({ view }),
});

const actor = object({
  id: text,
  type: v.picklist(['car', 'scooter', 'lorry', 'bus', 'auto', 'cycle', 'walker', 'animal', 'train']),
  heading: v.picklist(['oncoming', 'same', 'crossing']),
  t: v.optional(number),
  side: v.optional(side),
  meetAt: v.optional(object({ playerToBend: number, orStopped: v.optional(positive) })),
  followGap: v.optional(positive),
  look: v.optional(text),
  angle: v.optional(number),
  mergeT: v.optional(number),
  pushes: v.optional(flag),
  parkedAt: v.optional(station),
  holdGap: v.optional(positive),
  pauseSeconds: v.optional(positive),
  replyToHorn: v.optional(positive),
  replyAudible: v.optional(flag),
  speedKmh: v.optional(positive),
  after,
  load: v.optional(v.string()),
  track: v.optional(text),
  order: v.optional(v.picklist(['first', 'yields'])),
  holdAt: v.optional(station),
  lamp: v.optional(text),
  beam: v.optional(v.picklist(['none', 'high'])),
});

const pass = object({
  id: text,
  prompted: flag,
  path: some(object(ref)),
  start: pose,
  restart: pose,
  bend: v.optional(object({ ...ref, line: number, exit: number })),
  holdOnSlope: v.optional(flag),
  camera: list(object({ at: condition, view, lockUntil: v.optional(v.literal('exitVisible')) })),
  air: v.optional(positive),
  doorOpen: v.optional(flag),
  handbrake: v.optional(flag),
  beats: list(object({ when: condition, do: some(action), chain: v.optional(flag), manualOnly: v.optional(flag) })),
  variants: some(object({ id: text, weight: positive, weather: v.optional(v.picklist(['dry', 'rain'])), light: v.optional(v.literal('night')), load: v.optional(text), humps: v.optional(list(object({ piece: text, s: number, length: positive, height: number }))), actors: list(actor) })),
  limitKmh: v.optional(positive),
  stopIn: v.optional(stretch),
  mustStop: v.optional(stretch),
  aimFar: v.optional(positive),
  ownSteering: v.optional(stretch),
  parkIn: v.optional(bay),
  endOnHandbrake: v.optional(flag),
  ground: v.optional(object({
    shape: v.picklist(['h', 'gate', 'sbend', 'parallel', 'turn', 'garage', 'zigzag']), piece: text, s: number,
    m: v.optional(number), mirror: v.optional(flag), hints: v.optional(list(text)),
  })),
  afterReverse: v.optional(flag),
  end: station,
  restarts: v.optional(list(pose)),
  yard: v.optional(stretch),
  tracks: v.optional(v.record(text, some(object(ref)))),
  lines: v.optional(list(object({
    id: text, at: station, kind: line, clear: v.optional(station), lamp: v.optional(text), check: v.optional(positive),
  }))),
  lamps: v.optional(list(object({
    id: text, kind: v.picklist(['signal', 'gate']), first: lampState, change: station,
    steps: some(object({ state: lampState, seconds: positive })), at: v.optional(station),
  }))),
  next: v.optional(object({ left: v.optional(text), straight: v.optional(text), right: v.optional(text) })),
  mayOvertake: v.optional(stretch),
});

const base = {
  then: v.picklist(['mention', 'note', 'rewind']),
  text,
  passes: v.optional(list(text)),
  restart: v.optional(pose),
  approvedBy: v.optional(v.literal('instructor')),
};

const PARAM_TYPES: Record<ParamRuleType, true> = {
  rightHalf: true, noLook: true, noShoulderLook: true, signalBeforeLook: true, movedIntoRoadUser: true, missedStopBox: true,
  harshBraking: true, joinedInFront: true, joinedWithoutLook: true, tooClose: true, humpSpeed: true, brakingOnHump: true,
  wentRoundHump: true, potholeSpeed: true, swervedRoundPothole: true, zoneSpeed: true, busSpeed: true, droveIntoNarrow: true, reversedWithoutLook: true, reverseSpeed: true, reversedTooFar: true,
  reversedToward: true, blockedPlace: true, hornToPush: true, notInBay: true, walkerNotGivenWay: true, passedIntoOncoming: true,
  hornAtWalker: true, gripLost: true, footDown: true, outsidePath: true, satInBlindSpot: true, rearCut: true, lowAir: true, brakesFaded: true, noHoldSpeed: true,
  wheelLift: true, lowGate: true, stalled: true,
  roughRide: true, doorOpenMoving: true, stopTooFar: true, rolledBack: true, wheelsWrong: true,
  madeThemBrake: true, junctionSpeed: true, ranLine: true, stoppedOnCrossing: true, overtookWrong: true, outOfLane: true, turnSignal: true, passSignal: true,
  spedUpWhilePassed: true, highBeamAtOthers: true, wrongArm: true,
};

const rule = v.variant('type', [
  object({
    ...base, type: v.literal('tooFast'), from: object({ toBend: number }), until: v.literal('exitVisible'), factor: positive,
    hold: number, ifHorn: v.optional(text), reveal: v.optional(v.literal('sightVersusStop')), kmh: v.optional(number),
  }),
  object({ ...base, type: v.literal('speedUpAfterHorn'), gainKmh: positive, within: positive, until: v.literal('exitVisible') }),
  object({ ...base, type: v.literal('overCentre'), by: number, hold: number, zone: v.optional(zone) }),
  object({ ...base, type: v.literal('offRoad'), by: number, farText: v.optional(text), backText: v.optional(text) }),
  object({ ...base, type: v.literal('swerve'), steer: number, within: positive, ofSeeing: text, brakeUnder: number }),
  object({ ...base, type: v.literal('contact'), rearText: v.optional(text), sideText: v.optional(text) }),
  object({ ...base, type: v.literal('wentFirst'), before: text, moved: number }),
  object({ ...base, type: v.literal('hornOveruse') }),
  object({ ...base, type: v.literal('stoppedWithoutNeed'), zone: v.optional(zone), seconds: positive }),
  object({ ...base, type: v.literal('noShortHorn') }),
  object({
    ...base,
    type: v.picklist(Object.keys(PARAM_TYPES) as ParamRuleType[]),
    zone: v.optional(zone),
    piece: v.optional(text),
    from: v.optional(number),
    to: v.optional(number),
    kmh: v.optional(positive),
    hold: v.optional(number),
    within: v.optional(positive),
    distance: v.optional(number),
    brakeOver: v.optional(number),
    elseText: v.optional(text), trainText: v.optional(text),
    bay: v.optional(bay),
    looks: v.optional(list(look)),
    atAll: v.optional(flag),
    actor: v.optional(text),
    turn: v.optional(v.picklist(['left', 'right'])),
    course: v.optional(some(v.tuple([number, number]))),
    line: v.optional(text),
    band: v.optional(v.tuple([number, number])),
  }),
]);

const habit = <const E extends v.ObjectEntries>(entries: E) =>
  object({
    ...entries,
    needs: v.optional(v.picklist([...Object.keys(PARAM_TYPES), 'tooFast', 'wentFirst'] as Rule['type'][])),
    at: v.optional(stretch),
    passes: v.optional(list(text)),
  });
const check = v.variant('type', [
  habit({ type: v.literal('brakingDoneBefore'), toBend: number }),
  habit({ type: v.literal('keptLeft'), share: number, zone: v.optional(zone) }),
  habit({ type: v.literal('noHornOveruse') }),
  habit({
    type: v.literal('lookedBefore'), looks: some(look), within: positive,
    before: v.optional(v.picklist(['moving', 'braking', 'reversing', 'junction'])),
  }),
  habit({ type: v.literal('signalAfterMirror') }),
  habit({ type: v.literal('stoppedInBox') }),
  habit({ type: v.literal('noRollBack'), metres: positive }),
  habit({ type: v.literal('parkedWheels'), turn: v.picklist(['left', 'right']) }),
  habit({ type: v.literal('parkedTrue'), degrees: positive, metres: number }),
  habit({ type: v.literal('noHarshBraking') }),
  habit({ type: v.literal('speedAtMost'), kmh: positive, zone: v.optional(zone), reversing: v.optional(flag) }),
  habit({ type: v.literal('atMostVSafe'), zone: v.optional(zone) }),
  habit({ type: v.literal('stoppedForActor'), actor: text }),
  habit({ type: v.literal('noBrakeOnHump') }),
  habit({ type: v.literal('signalled') }),
  habit({ type: v.literal('feetUp') }),
]);

export const LevelSchema = object({
  schema: v.literal(1),
  id: text,
  title: text,
  errand: text,
  cargo: text,
  roads: some(text),
  boxes: v.optional(list(text)),
  /** Values that are our own choice until an instructor confirms them. */
  unconfirmed: v.optional(v.array(text)),
  profile: v.record(
    text,
    object({
      smooth: v.optional(positive),
      width: positive,
      grade: some(v.tuple([number, number])),
      shoulder: v.optional(
        list(object({ side, from: number, to: number, width: positive, surface: v.picklist(['paved', 'firm', 'soft']) })),
      ),
      humps: v.optional(list(object({ s: number, length: positive, height: number }))),
    }),
  ),
  blockers: list(
    object({
      id: text, type: v.picklist(['bank', 'wall', 'vehicle', 'building']), piece: text, from: number, to: number, side,
      back: number, height: positive,
    }),
  ),
  props: list(
    object({
      id: text,
      type: v.pipe(
        v.string(),
        v.regex(
          /^(sign\..+|roadMirror|roadMirror\.broken|stopBox|bay|cone|post|parkedVan|crossing|heightGate)$/,
          'must be sign.<name>, roadMirror, roadMirror.broken, stopBox, bay, cone, post, parkedVan, crossing or heightGate',
        ),
      ),
      piece: text, s: number, side, height: v.optional(positive), passes: v.optional(list(text)),
    }),
  ),
  quiet: v.optional(list(stretch)),
  patches: v.optional(list(object({ ...ref, from: number, to: number, ground: v.picklist(['wet', 'gravel', 'paint']) }))),
  doubleStop: v.optional(flag),
  praise: v.optional(text),
  defaults: object({
    vehicle: text,
    otherSpeedKmh: positive,
    otherDelay: number,
    otherBrake: positive,
    vSafe: object({ delay: number, brake: positive, share: positive, gap: number }),
    blindSpots: v.optional(flag),
    reverseKmh: v.optional(positive),
    verge: v.optional(v.pipe(number, v.minValue(0))),
  }),
  vehicles: v.optional(some(text)),
  picture: v.optional(object({ traces: v.optional(flag), blindAreas: v.optional(flag) })),
  drill: v.optional(object({
    goal: v.picklist(['bite', 'moveOff', 'crawl', 'climb', 'hillStart']),
    hold: v.optional(positive),
    metres: v.optional(positive),
    stops: v.optional(number),
    maxKmh: v.optional(positive),
    rolledCm: v.optional(positive),
    handbrake: v.optional(list(text)),
    footOnly: v.optional(list(text)),
  })),
  potholes: v.optional(list(object({
    piece: text, s: number, t: number, length: positive, width: positive, water: v.optional(flag), passes: v.optional(list(text)),
  }))),
  passes: some(pass),
  rules: list(rule),
  stars: object({
    safe: object({ passes: list(text), rewinds: number }),
    careful: list(check),
    carefulAtLeast: v.optional(number),
  }),
});

type Parsed = v.InferOutput<typeof LevelSchema>;
type Keys<T> = T extends unknown ? keyof T : never;
type Same<A, B> = [Keys<A>] extends [Keys<B>] ? ([Keys<B>] extends [Keys<A>] ? true : false) : false;
type ParsedPass = Parsed['passes'][number];
true satisfies Same<Level, Parsed> & Same<Pass, ParsedPass> & Same<Rule, Parsed['rules'][number]>;
true satisfies Same<Pass['beats'][number]['when'], ParsedPass['beats'][number]['when']> &
  Same<Pass['beats'][number]['do'][number], ParsedPass['beats'][number]['do'][number]> &
  Same<Pass['variants'][number]['actors'][number], ParsedPass['variants'][number]['actors'][number]>;
