/** The geometry and rules of one pass, worked out once from the level. */
import { placeBay } from '../bay.ts';
import { createCourse, type CoursePlace } from '../course.ts';
import { createPath, pathU } from '../path.ts';
import { createPaving, plantings } from '../town/box.ts';
import { distanceAt, lanePoint, pieceLength } from '../road/lane.ts';
import { holesOn } from '../road/potholes.ts';
import { blockerOutlines } from '../road/surface.ts';
import { placeGround } from '../road/grounds.ts';
import { yardSolids } from '../road/solids.ts';
import type { Range, Span } from '../rules/index.ts';
import { createBlocking } from '../sight.ts';
import { createMovement } from '../parked.ts';
import { habitLooks, ignored } from '../stars.ts';
import type { ActorContext } from '../traffic.ts';
import type { Level, PieceId, Road, Rule, SceneConfig, Stretch } from '../types.ts';
import { VEHICLES } from '../vehicle/index.ts';
import { footprintOf, frontReach, tyresOf } from '../vehicle/shape.ts';
import { riderSight } from '../vehicle/twoWheeler.ts';

/** Speed limiter of chapter 1. */
export const LIMIT = 40 / 3.6;
/** Metres over which path help lets go before a taught turn, and takes hold again after it. */
export const HELP_FADE = 8;
/** Keeping left is judged in every level, also where its data does not say so. */
const KEEP_LEFT: Rule = { type: 'rightHalf', then: 'rewind', text: 'road.right_half', elseText: 'road.keep_left' };

/** Everything of a pass that stays the same from attempt to attempt: the variant, the path, what stands beside it and the rules on it. */
export function setUpPass(config: SceneConfig, level: Level, roads: Record<PieceId, Road>) {
  const pass = level.passes.find((p) => p.id === config.pass);
  const variant = pass?.variants.find((v) => v.id === config.variant);
  if (!pass || !variant) throw new Error(`No pass ${config.pass} variant ${config.variant}`);

  const vehicle = VEHICLES[config.vehicle];
  for (const id of [config.vehicle, level.defaults.vehicle]) {
    if (!Object.hasOwn(VEHICLES, id)) throw new Error(`No vehicle ${id}`);
  }
  const footprint = footprintOf(vehicle);
  const tyres = tyresOf(vehicle);
  const front = frontReach(vehicle);
  if (variant.humps) {
    roads = { ...roads };
    for (const { piece, ...hump } of variant.humps) roads[piece] = { ...roads[piece], humps: [...(roads[piece].humps ?? []), hump] };
  }
  for (const { piece, passes, ...hole } of level.potholes ?? []) {
    if (passes && !passes.includes(pass.id)) continue;
    roads = { ...roads, [piece]: { ...roads[piece]!, potholes: [...(roads[piece]!.potholes ?? []), hole] } };
  }
  const path = createPath(roads, pass.path);
  const holes = holesOn(path.pieces);
  const paving = createPaving(path);
  // Each piece has its own frame, so a blocker of another pass's piece would land anywhere. A junction's arms share one.
  const driven = level.blockers.filter((b) => path.pieces.some((p) => p.road.id === b.piece) || paving.arms.some((r) => r.id === b.piece));
  const outlines = [...driven.flatMap((b) => blockerOutlines(roads[b.piece], b)), ...plantings(path)];
  const blocking = createBlocking(outlines);
  // Posts and kerbs are too low to hide anything: they are solid, but not in `blocking`.
  const ground = pass.ground && placeGround(pass.ground, vehicle);
  if (ground) outlines.push(...yardSolids(roads[ground.layout.piece], ground.layout));
  const lineU = pass.bend ? pathU(path, pass.bend.piece, pass.bend.line) : NaN;
  const exitU = pass.bend ? pathU(path, pass.bend.piece, pass.bend.exit) : NaN;
  const endU = pathU(path, pass.end.piece, pass.end.s);
  const context: ActorContext = { path, blocking, defaults: level.defaults, lineU, exitU };
  const rain = variant.weather === 'rain';
  const limit = pass.limitKmh ? Math.min(LIMIT, pass.limitKmh / 3.6) : LIMIT;
  const backLimit = level.defaults.reverseKmh ? level.defaults.reverseKmh / 3.6 : LIMIT;
  const onPath = (piece: PieceId | undefined): boolean => !piece || path.pieces.some((p) => p.road.id === piece);
  const range = ({ piece, from, to }: Stretch): Range => ({ from: pathU(path, piece, from), to: pathU(path, piece, to) });
  const stretches = (list: Stretch[] | undefined): Range[] => (list ?? []).filter((s) => onPath(s.piece)).map(range);
  const quiet = stretches(level.quiet);
  const yards = stretches(pass.yard && [pass.yard]);
  const own = stretches(pass.ownSteering && [pass.ownSteering]);
  /** Path help's part of the steering at a station: none inside the taught turn, fading either side. */
  const helpShare = (u: number): number =>
    own.reduce((least, r) => Math.min(least, Math.max(0, r.from - u, u - r.to) / HELP_FADE), 1);
  // A patch's stations count in its own direction, which need not be the pass's.
  const patches = (level.patches ?? []).filter((p) => onPath(p.piece)).map(({ piece, rev = false, from, to, ground }) => {
    const found = path.pieces.find((p) => p.road.id === piece)!;
    const length = pieceLength(found.road);
    const same = rev === (found.rev ?? false);
    return { ...range(same ? { piece, from, to } : { piece, from: length - to, to: length - from }), ground };
  });
  const within = (list: Range[], u: number): boolean => {
    for (const r of list) if (u >= r.from && u <= r.to) return true;
    return false;
  };

  const humps: Range[] = path.pieces.flatMap(({ road, rev, start }) =>
    (road.humps ?? []).map((hump) => {
      const near = distanceAt(road, hump.s);
      const far = distanceAt(road, hump.s + hump.length);
      return rev ? { from: start + road.length - far, to: start + road.length - near } : { from: start + near, to: start + far };
    }),
  );

  /** A rule's `piece`, `from`, `to` and `bay` on this path. */
  function spanOf(rule: Rule): Span | undefined {
    if ('bay' in rule && rule.bay) {
      const u = pathU(path, rule.bay.piece, rule.bay.s);
      return { from: u, to: u, bay: placeBay(path, rule.bay) };
    }
    if (!('piece' in rule) || !rule.piece) return undefined;
    const found = path.pieces.find((p) => p.road.id === rule.piece)!;
    const from = typeof rule.from === 'number' ? pathU(path, rule.piece, rule.from) : found.start;
    const end = typeof rule.from === 'number' ? from : found.start + found.road.length;
    return { from, to: rule.to === undefined ? end : pathU(path, rule.piece, rule.to) };
  }

  const active = level.rules.filter(
    (r) => (!r.passes || r.passes.includes(pass.id)) && onPath('piece' in r ? r.piece : r.type === 'notInBay' ? r.bay?.piece : undefined),
  );
  const rules = level.rules.some((r) => r.type === 'rightHalf') ? active : [...active, KEEP_LEFT];
  const spans = rules.map(spanOf);
  const judgesWrongArm = rules.some((r) => r.type === 'wrongArm');
  const habits = level.stars.careful;
  // One course a pass: the first rule that has one.
  const coursed = active.find((r) => 'course' in r && r.course);
  const course = coursed && 'course' in coursed
    ? createCourse(coursed.course!.map(([s, t]) => lanePoint(roads[coursed.piece!], s, t, false, { x: 0, z: 0, heading: 0 })))
    : undefined;
  const onCourseAt: CoursePlace = { along: 0, off: 0, done: false };
  const onward = { x: 0, z: 0 };
  const onward2 = { x: 0, z: 0 };
  const sighted = riderSight(vehicle, level.defaults.vSafe, rain);
  const habitAt = habits.map((h) => (h.at && onPath(h.at.piece) ? range(h.at) : undefined));
  const habitSkipped = habits.map((h) => ignored(h, level) || !onPath(h.at?.piece) || !(h.passes?.includes(pass.id) ?? true));
  const bay = pass.parkIn && placeBay(path, pass.parkIn);
  const movement = createMovement();
  const habitTargets = habits.map((h) => (h.type === 'lookedBefore' ? habitLooks(h, level) : []));
  const boxRule = rules.findIndex((r) => r.type === 'missedStopBox');
  const boxSpan = spans[boxRule];
  const boxRuleData = rules[boxRule];

  return { pass, variant, vehicle, footprint, tyres, front, path, holes, paving, outlines, blocking, ground, lineU, exitU, endU, context, rain, limit, backLimit, onPath, quiet, yards, own, helpShare, patches, within, humps, rules, spans, judgesWrongArm, habits, course, onCourseAt, onward, onward2, sighted, habitAt, habitSkipped, bay, movement, habitTargets, boxSpan, boxRuleData, roads };
}
