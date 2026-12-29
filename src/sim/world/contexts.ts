/** Builds what the rules of a pass are judged on. */
import type { Course, CoursePlace } from '../course.ts';
import type { Town } from '../town/town.ts';
import type { Range, RuleActor, RuleContext, Span } from '../rules/index.ts';
import { type createMovement, measure } from '../parked.ts';
import type { HabitContext } from '../stars.ts';
import type { ActorId, Rule, World, Vehicle } from '../types.ts';
import type { PlacedBay } from '../bay.ts';
import { DT } from './step.ts';

/** The numbers the rules and the habits read, filled in again each step. */
export function createContexts({
  world, vehicle, front, ruleActors, humps, holes, tyres, player, course, onCourseAt, town, boxSpan, boxRuleData, bay, movement,
}: {
  world: World;
  vehicle: Vehicle;
  front: number;
  ruleActors: Map<ActorId, RuleActor>;
  humps: Range[];
  holes: RuleContext['potholes'];
  tyres: RuleContext['tyres'];
  player: World['player'];
  course: Course | undefined;
  onCourseAt: CoursePlace;
  town: Town;
  boxSpan: Span | undefined;
  boxRuleData: Rule;
  bay: PlacedBay | undefined;
  movement: ReturnType<typeof createMovement>;
}) {
  const judged: RuleContext = {
    time: 0, dt: DT, speed: 0, vSafe: 0, exitVisible: false, u: 0, toBend: NaN, inBend: false, steerInput: 0, brake: 0,
    stopped: false, rightOfCentre: 0, pastEdge: 0, rearPastEdge: 0, frontPastEdge: 0, roadHeading: 0, contact: false, horn: world.horn, hornStarted: false,
    shortHorn: false, actors: ruleActors, prevU: 0, inYard: false, contactRear: false, contactSide: false, looks: world.looks,
    vehicleLooks: vehicle.looks, front, rear: vehicle.rearOverhang, halfWidth: vehicle.width / 2,
    wheelbase: vehicle.wheelbase, t: 0, roadLeft: 0, roadRight: 0, moved: 0, prevMoved: 0, backed: 0,
    prevBacked: 0, movedFrom: 0, backSpeed: 0, signalled: false, parked: false, rolled: 0, joined: false, slowing: 0, humps, potholes: holes,
    x: 0, z: 0, heading: 0, tyres, player, vehicle, events: world.events, course: course && onCourseAt, town,
  };
  const habitContext: HabitContext = {
    rules: judged,
    indicator: 'off',
    box:
      boxSpan && boxRuleData.type === 'missedStopBox' ? { ...boxSpan, margin: boxRuleData.distance ?? 2 } : undefined,
    parked: bay && (() => measure(bay, vehicle, player, movement.state)),
  };
  return { judged, habitContext };
}
