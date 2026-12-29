/**
 * The simulation of one pass of a level. `step` moves it by 1/60 s. Nothing here
 * assumes a car: what the player drives is `world.vehicle`, and its movement and
 * shape come from vehicle/step.ts and vehicle/shape.ts.
 */
import { doorOf, isPassenger } from './stops.ts';
import { contactPart, overlaps, touchedOutline, type Touch } from './contact.ts';
import { coursePoint, followCourse } from './course.ts';
import { createCrossings } from './crossings.ts';
import { createEnding } from './ending.ts';
import { createNeeds } from './needs.ts';
import { createDoubleStop, haltActor, holdPedals, learnerDecel, onCourse, report, resetDoubleStop, type Evidence, type Learner } from './doublestop.ts';
import { locate, pathU, pointOnPath, slopeOnPath, widthsOnPath, type PathPoint, type PathPosition } from './path.ts';
import { nextRandom, seedRng } from './rng.ts';
import { createTown } from './town/town.ts';
import { dipAt } from './road/potholes.ts';
import { surfaceAt, type Widths } from './road/surface.ts';
import { causeRank, createRuleState, SHORT_PRESS, stepRule, type RuleActor } from './rules/index.ts';
import { CELL_ROWS, createSightState, createSweep, seenTo, sweepCells, vSafeFor } from './sight.ts';
import { measure } from './parked.ts';
import { createHabitState, stepHabit, type HabitState } from './stars.ts';
import { clearOf, createActor, hearHorn, placeActor, stepActor, type Actor, type Ahead } from './traffic.ts';
import { met, type TriggerContext } from './triggers.ts';
import type { Action, ActorId, DriveInput, Ground, Level, Mistake, Pass, PieceId, Pose, Road, Rule, SceneConfig, World } from './types.ts';
import { eyePoint, playerOutline } from './vehicle/shape.ts';
import { createShift, resetShift } from './vehicle/shift.ts';
import { stepVehicle, type VehicleConditions } from './vehicle/step.ts';
import { createSuspension, stepSuspension, type Suspension } from './vehicle/suspension.ts';
import { LIMIT, HELP_FADE, setUpPass } from './world/setup.ts';
import { createContexts } from './world/contexts.ts';
import { DT } from './world/step.ts';
import type { Sim, SimOptions } from './world/api.ts';

export { DT };
export type { Sim, SimOptions } from './world/api.ts';

/** Sight distance is measured 10 times a second. */
const SIGHT_EVERY = 6;
const STOPPED_SPEED = 0.5 / 3.6;
const STOPPED_AFTER = 0.8;
/** Time between a rewind mistake and the freeze, in which an earlier cause may show. */
const REWIND_AFTER = 0.4;
/** Path help: how fast the steering input moves the line, and how far ahead it aims. */
const HELP_RATE = 1.2;
const AIM_NEAR = 3;
const AIM_FAR = 6;
/**
 * The indicator's cancel: the vehicle's path has curved its way more tightly than this, 1/m,
 * then the road wheels are back within this angle of straight.
 */
const TURNED = 0.08;
const STRAIGHT = 0.05;
/** Metres after which moving off is over. Our own figure. */
const PULLED_OUT = 12;
/** Rain weakens grip and brakes. Guesses, not measured. */
const RAIN_BRAKE = 0.8;
const RAIN_AY = 3;
/** How fast the quiet-zone edge turns the vehicle back along the road, rad/s. */
const EDGE_TURN = 0.8;
/** "Looks to the exit": the road turns this much within so many metres, and the look is this fresh. */
const EXIT_AHEAD = 8;
const EXIT_TURN = 0.05;
const EXIT_LOOK = 2;

/** Draws a variant of a pass by weight from the state of `holder`. */
export function pickVariant(pass: Pass, holder: { rng: number }): string {
  let left = nextRandom(holder) * pass.variants.reduce((sum, v) => sum + v.weight, 0);
  for (const variant of pass.variants) {
    left -= variant.weight;
    if (left < 0) return variant.id;
  }
  return pass.variants[pass.variants.length - 1].id;
}

export function createSim(config: SceneConfig, level: Level, roads: Record<PieceId, Road>, options: SimOptions = {}): Sim {
  const {
    roads: laid, pass, variant, vehicle, footprint, tyres, front, path, holes, paving, outlines, blocking, ground,
    lineU, exitU, endU, context, rain, limit, backLimit, onPath, quiet, yards, own, helpShare, patches, within, humps,
    rules, spans, judgesWrongArm, habits, course, onCourseAt, onward, onward2, sighted, habitAt, habitSkipped, bay,
    movement, habitTargets, boxSpan, boxRuleData,
  } = setUpPass(config, level, roads);
  const world: World = {
    config,
    vehicle,
    level,
    roads: laid,
    outlines,
    phase: 'driving',
    time: 0,
    stepCount: 0,
    attempt: 1,
    rewinds: 0,
    rng: 0,
    weather: variant.weather ?? 'dry',
    light: variant.light ?? 'day',
    lamps: [],
    player: {
      piece: '', s: 0, t: 0, x: 0, y: 0, z: 0, heading: 0, speed: 0, steer: 0, throttle: 0, brake: 0, clutch: 0,
      handbrake: false, selector: 'D', gear: 0, rpm: vehicle.engine.idleRpm, shift: createShift(), engineOn: true, stalled: false,
      indicator: 'off', horn: false, lean: 0, pathIndex: 0, roadIndex: 0, pitch: 0, roll: 0, heave: 0,
      air: 0, heat: 0, door: 'closed', load: -1, lift: 0, sway: 0, footDown: false, holdSpeed: false, overFor: 0, slowFor: 0, pedal: 0, beam: 'dip',
    },
    actors: [],
    sight: createSightState(),
    looks: { last: {} },
    horn: { pressedAt: -1, releasedAt: -1, recent: [] },
    camera: { view: 'tilted', locked: false },
    cue: 'off',
    doubleStop: createDoubleStop(),
    edgeHeld: false,
    habits: [],
    parked: null,
    beatsFired: [],
    ruleStates: [],
    mistakes: [],
    events: [],
  };
  const town = createTown({ world, roads: laid, pass, path, paving, blocking, actors: () => actors });
  world.lamps = town.lamps.now;
  context.inView = (actor) => town.lightSees(actor);
  context.mayRoll = (train) => town.crossings.mayRoll(train);
  context.lampState = (lamp) => town.crossings.stateOf(lamp);
  const player = world.player;
  const where: PathPosition = { u: 0, t: 0, s: 0, pathIndex: 0, roadIndex: -1 };
  const wheel: PathPosition = { u: 0, t: 0, s: 0, pathIndex: 0, roadIndex: -1 };
  const eye: PathPoint = { x: 0, y: 0, z: 0, heading: 0 };
  const at: PathPoint = { x: 0, y: 0, z: 0, heading: 0 };
  const widths: Widths = { left: 0, right: 0, shoulderLeft: 0, shoulderRight: 0 };
  const polygon = playerOutline(player, vehicle, undefined, footprint);
  const touch: Touch = { id: '', edge: [] };
  const sweep = createSweep();
  const ahead: Ahead = {
    u: 0, t: 0, front, rear: vehicle.rearOverhang, halfWidth: vehicle.width / 2, stopped: false, eye, seenTo: 0, time: 0,
    reverseFor: 0, lookedBack: false, stoppedFor: 0, door: 'closed', stop: doorOf(vehicle),
    middle: player, heading: 0, looks: world.looks,
  };
  const aim = { alpha: 0, lookahead: AIM_NEAR, share: 1 };
  const stop = world.doubleStop;
  const held = {} as DriveInput;
  const learner: Learner = {
    u: 0, t: 0, front, rear: vehicle.rearOverhang, halfWidth: vehicle.width / 2, along: 0, across: 0, decel: 0, lag: 0, time: 0,
  };
  const evidence: Evidence = { speed: 0, vSafe: 0, rightOfCentre: 0, lookedLeft: 0, lookedRight: 0, lookedBack: false };
  /** Once a drive, so it outlives `restart`. No instructor sits beside a rider, with a brake of their own. */
  let stopSpent = !level.doubleStop || !!options.doubleStopResting || vehicle.family === 'twoWheeler';
  const under: { front: Ground; rear: Ground } = { front: 'paved', rear: 'paved' };
  const conditions: VehicleConditions = {
    ground: under,
    slope: 0, limit: LIMIT, brakeScale: rain ? RAIN_BRAKE : 1, gearbox: config.gearbox,
    ayMax: rain ? Math.min(RAIN_AY, vehicle.ayMax) : vehicle.ayMax, aim: null,
  };
  const ruleActors = new Map<ActorId, RuleActor>();
  let suspension: Suspension = createSuspension();
  let actors: Actor[] = [];
  let helpT = 0;
  /** The wheel has been turned the way the indicator shows, so straightening it cancels. */
  let turned = false;
  /** Metres driven since a signal given at rest, for moving off; NaN for any other signal. */
  let pulledOut = NaN;
  let stoppedFor = 0;
  let shortHorn = false;
  let pending: Mistake | null = null;
  let pendingSince = 0;
  let touching = false;
  let camerasFired: boolean[] = [];
  let habitStates: HabitState[] = [];
  let rewound: Rule | null = null;
  let rewoundU = 0;
  let inQuiet = false;
  let offLeft = false;

  const crossings = createCrossings(pass.beats, (station) => pathU(path, station.piece, station.s));
  const ending = createEnding(pass, path, tyres, ground, vehicle.length / 2 - vehicle.rearOverhang);
  const atEnd = { u: 0, front: 0, stopped: false, dt: DT };
  const needs = createNeeds(level, pass, path, doorOf(vehicle), !!ground);
  /** Beats whose hints were said before the restart point, so they stay unsaid. */
  let spent: boolean[] = [];
  /** Restart points that count only once stood at, and have been. */
  const stood = new Set<Pose>();
  const standable = (pass.restarts ?? []).filter((pose) => pose.onceStood);

  const actorById = (id: ActorId): Actor | undefined => actors.find((a) => a.state.id === id);
  const eyeU = (): number => where.u + vehicle.eye.ahead;

  const triggers: TriggerContext = {
    u: 0,
    toBend: NaN,
    time: 0,
    stoppedFor: 0,
    speed: 0,
    brake: 0,
    front: 0,
    crossedAt: (station) => crossings.at(station),
    indicator: 'off',
    handbrake: false,
    selector: 'D',
    looks: world.looks,
    uAt: (station) => pathU(path, station.piece, station.s),
    seen: (id) => !!actorById(id)?.state.visible,
    bothStopped: (id) => {
      const actor = actorById(id);
      return stoppedFor >= STOPPED_AFTER && !!actor?.state.visible && actor.state.speed === 0;
    },
    green: (lamp) => town.crossings.stateOf(lamp) === 'green',
    clearOf: (id) => {
      const actor = actorById(id);
      return !!actor && actor.state.seenAt >= 0 && clearOf(actor, town.tracks.aheadOf(actor.spec, ahead));
    },
  };

  const { judged, habitContext } = createContexts({
    world, vehicle, front, ruleActors, humps, holes, tyres, player, course, onCourseAt, town, boxSpan, boxRuleData, bay, movement,
  });

  /** What an axle at `at`, world `x`, `z`, stands on. A patch is on the road only. */
  function groundAt(at: PathPosition, x: number, z: number): Ground {
    const { road, rev } = path.pieces[at.pathIndex];
    let surface: Ground = surfaceAt(road, at.s, at.t, rev);
    // A yard is made ground on the left of the road.
    if (at.t < 0 && within(yards, at.u)) surface = 'paved';
    if (surface !== 'paved' && paving.covers(x, z)) surface = 'paved';
    if (surface !== 'paved') return surface;
    for (const patch of patches) if (at.u >= patch.from && at.u <= patch.to) return patch.ground;
    return rain ? 'wet' : 'paved';
  }

  /** The ground under the middle of each axle. */
  function standOn(): void {
    under.rear = groundAt(where, player.x, player.z);
    wheel.pathIndex = player.pathIndex;
    wheel.roadIndex = player.roadIndex;
    const { wheelbase } = vehicle;
    const x = player.x + wheelbase * Math.sin(player.heading);
    const z = player.z - wheelbase * Math.cos(player.heading);
    locate(path, x, z, wheel);
    under.front = groundAt(wheel, x, z);
  }

  /** How far right the course turns a little way ahead of the player, radians. */
  function courseTurn(): number {
    const heading = (along: number): number => {
      const from = coursePoint(course!, along, onward);
      const to = coursePoint(course!, along + 0.5, onward2);
      return Math.atan2(to.x - from.x, from.z - to.z);
    };
    return heading(onCourseAt.along + EXIT_AHEAD / 2) - heading(onCourseAt.along);
  }

  /** Whether a fresh shoulder look is on the side the road is about to turn to. */
  function looksToExit(): boolean {
    const turn = course ? courseTurn() : pointOnPath(path, where.u + EXIT_AHEAD, 0, at).heading - pointOnPath(path, where.u, 0, at).heading;
    const bend = Math.atan2(Math.sin(turn), Math.cos(turn));
    const seen = world.looks.last[bend > 0 ? 'rightShoulder' : 'leftShoulder'];
    return Math.abs(bend) > EXIT_TURN && seen !== undefined && world.time - seen <= EXIT_LOOK;
  }

  /** Road height at `u` metres ahead of the player, `t` from the centre. */
  const heightAhead = (u: number, t: number): number => pointOnPath(path, where.u + u, t, at).y;

  /** The player's path position, height, eye and outline, after it has moved. */
  function place(): void {
    where.pathIndex = player.pathIndex;
    where.roadIndex = player.roadIndex;
    locate(path, player.x, player.z, where);
    player.pathIndex = where.pathIndex;
    player.roadIndex = where.roadIndex;
    const piece = path.pieces[where.pathIndex];
    player.piece = piece.road.id;
    player.rev = piece.rev;
    player.s = where.s;
    player.t = where.t;
    player.y = heightAhead(0, where.t);
    eyePoint(player, vehicle, heightAhead(vehicle.eye.ahead, where.t + vehicle.eye.right), eye);
    playerOutline(player, vehicle, polygon, footprint);
    ahead.u = where.u;
    ahead.t = where.t;
    ahead.heading = player.heading;
  }

  function look(): void {
    const seen = town.reach(seenTo(path, blocking, eye, eyeU(), 0), eyeU());
    ahead.seenTo = seen;
    world.sight.distance = Math.max(0, seen - where.u - front);
    const lag = (vehicle.air?.ramp ?? 0) / 2;
    world.sight.vSafe = vSafeFor(world.sight.distance, sighted.params, sighted.brakeScale ?? conditions.brakeScale, lag);
    if (seen >= exitU) world.sight.exitVisible = true;
  }

  /** `again` keeps the places of a ground that are already reached. */
  function reset(pose: Pose, again = false): void {
    world.phase = 'driving';
    world.time = 0;
    world.stepCount = 0;
    seedRng(world, config.seed);
    const u = pathU(path, pose.piece, pose.s);
    pointOnPath(path, u, pose.t, at);
    Object.assign(player, {
      x: at.x, z: at.z, heading: at.heading + ((pose.angle ?? 0) * Math.PI) / 180, speed: pose.kmh / 3.6, steer: 0, throttle: 0, brake: 0,
      handbrake: false, selector: 'D', indicator: 'off', horn: false, lean: 0, pitch: 0, roll: 0, heave: 0,
      engineOn: true, stalled: false,
      air: pass!.air ?? vehicle.air?.full ?? 0, heat: 0, door: pass!.doorOpen ? 'open' : 'closed', lift: 0, sway: 0, footDown: false, holdSpeed: false,
      overFor: 0, slowFor: 0, pedal: 0, beam: 'dip', load: vehicle.loads?.findIndex((load) => load.id === variant!.load) ?? -1,
      pathIndex: path.pieces.findIndex((p) => p.road.id === pose.piece), roadIndex: -1,
    });
    resetShift(player, vehicle);
    place();
    suspension = createSuspension(heightAhead(vehicle.wheelbase, pose.t), player.y);
    helpT = pose.t;
    turned = false;
    stoppedFor = 0;
    ahead.reverseFor = 0;
    ahead.stoppedFor = 0;
    ahead.lookedBack = false;
    ahead.door = player.door;
    crossings.reset(where.u + vehicle.wheelbase);
    ending.reset(again);
    needs.reset(where.u + front);
    inQuiet = within(quiet, where.u);
    offLeft = isOffLeft();
    judged.u = where.u;
    // A rolling start is not a move-off.
    judged.moved = pose.kmh === 0 ? 0 : Infinity;
    judged.prevMoved = judged.moved;
    judged.backed = 0;
    judged.prevBacked = 0;
    judged.movedFrom = 0;
    judged.speed = Math.abs(player.speed);
    judged.contactRear = false;
    judged.contactSide = false;
    shortHorn = false;
    pending = null;
    touching = false;
    Object.assign(onCourseAt, { along: 0, off: 0, done: false });
    world.sight.exitVisible = false;
    town.reset();
    look();
    sweep.row = 0;
    sweepCells(sweep, path, blocking, eye, eyeU(), CELL_ROWS, world.sight);
    actors = variant!.actors
      .filter((spec) => spec.track !== undefined || onPath(spec.parkedAt?.piece))
      .map((spec) => createActor(spec, town.tracks.contextOf(spec, context), u));
    ruleActors.clear();
    for (const actor of actors) {
      placeActor(actor, town.tracks.contextOf(actor.spec, context).path);
      const { front: nose, rear, width } = actor.shape;
      ruleActors.set(actor.state.id, {
        seenAt: -1, visible: false, speed: actor.state.speed, u: actor.u, type: actor.spec.type, heading: actor.spec.heading,
        t: actor.t, pace: 0, front: nose, rear, halfWidth: width / 2, ahead: 0, right: 0, present: false,
      });
    }
    world.actors = actors.map((a) => a.state);
    world.looks.last = {};
    world.horn.pressedAt = -1;
    world.horn.releasedAt = -1;
    world.horn.recent.length = 0;
    world.camera.view = 'tilted';
    world.camera.locked = false;
    world.cue = 'off';
    resetDoubleStop(stop);
    world.edgeHeld = false;
    habitStates = habits.map(createHabitState);
    world.habits = habits.map((_, i) => habitSkipped[i]);
    world.parked = null;
    movement.reset();
    world.beatsFired = pass!.beats.map(() => false);
    camerasFired = pass!.camera.map(() => false);
    world.ruleStates = rules.map(createRuleState);
    world.mistakes.length = 0;
    world.events.length = 0;
  }

  function apply(action: Action, unsaid: boolean): void {
    if ('hint' in action) {
      if (!inQuiet && !unsaid) world.events.push({ type: 'hint', text: action.hint });
      return;
    }
    if (inQuiet && 'view' in action && action.view === 'reveal') return;
    world.events.push({ type: 'action', action });
    if ('cue' in action) world.cue = action.cue;
    else if ('view' in action && !world.camera.locked) world.camera.view = action.view;
    else if ('send' in action) {
      const actor = actorById(action.send);
      if (!actor) return;
      actor.state.after = action.go;
      actor.sent = true;
      if (actor.state.phase === 'waiting') actor.state.phase = 'free';
    }
  }

  /** Horn, indicator and looks. True on the step the horn goes down. */
  function signals(input: DriveInput): boolean {
    const horn = world.horn;
    const started = input.horn && !player.horn;
    if (started) {
      horn.pressedAt = world.time;
      horn.recent.push(world.time);
      if (horn.recent.length > 8) horn.recent.shift();
      for (const actor of actors) hearHorn(actor, town.tracks.aheadOf(actor.spec, ahead));
    } else if (!input.horn && player.horn) {
      horn.releasedAt = world.time;
      if (horn.releasedAt - horn.pressedAt <= SHORT_PRESS) shortHorn = true;
    }
    player.horn = input.horn;
    if (input.indicator) {
      player.indicator = input.indicator;
      turned = false;
      pulledOut = Math.abs(player.speed) < STOPPED_SPEED ? 0 : NaN;
    }
    if (input.beam) player.beam = input.beam;
    if (input.look) {
      world.looks.last[input.look] = world.time;
      // Turning the head over a shoulder is how the screen and the keys look behind.
      if (input.look.endsWith('Shoulder') && vehicle.looks.includes('rear')) world.looks.last.rear = world.time;
      world.events.push({ type: 'look', target: input.look });
    }
    return started;
  }

  /**
   * As in a car, the indicator stops by itself as the wheel comes back from a turn.
   * A two-wheeler's does not, so its rider is told once for each signal.
   */
  function cancelIndicator(): void {
    if (player.indicator === 'off' || player.selector === 'R') return;
    const into = player.steer * (player.indicator === 'right' ? 1 : -1);
    if (Math.tan(into) / vehicle.wheelbase > TURNED) turned = true;
    pulledOut += Math.abs(player.speed) * DT;
    // A car that has moved off with no turn since has no more use for its signal.
    if ((turned && into < STRAIGHT) || (!turned && pulledOut > PULLED_OUT && vehicle.family === 'car')) {
      if (vehicle.family === 'twoWheeler') world.events.push({ type: 'hint', text: 'town.signal_off' });
      else player.indicator = 'off';
      turned = false;
    }
  }

  /** Stops the player short of anything solid. True on the step the touch begins. */
  function contact(x: number, z: number, heading: number): boolean {
    const wall = touchedOutline(polygon, outlines, touch);
    // Someone stepping up to a standing vehicle is not run into.
    const standing = Math.abs(player.speed) < STOPPED_SPEED;
    const actor = actors.find((a) => !a.gone && a.state.phase !== 'tied' && !(standing && isPassenger(a.state.after)) && overlaps(polygon, a.polygon));
    if (!wall && !actor) {
      touching = false;
      return false;
    }
    const began = !touching;
    touching = true;
    if (began && !inQuiet) {
      const part = contactPart(footprint, player.x, player.z, player.heading, actor ? actor.polygon : wall!.edge);
      world.events.push({ type: 'contact', with: actor ? actor.state.id : wall!.id, part });
      judged.contactRear = part === 'rear' || part === 'rearSide';
      judged.contactSide = part === 'side';
    }
    player.x = x;
    player.z = z;
    player.heading = heading;
    player.speed = 0;
    place();
    return began && !inQuiet;
  }

  /** Wholly off the road to the left, as in a yard. */
  function isOffLeft(): boolean {
    widthsOnPath(path, where.u, widths);
    return where.t + vehicle.width / 2 < -(widths.left + widths.shoulderLeft) && !paving.covers(player.x, player.z);
  }

  /** In a quiet zone the road edge takes the vehicle back, with no mistake. */
  function holdAtEdge(): void {
    judgeTyres();
    if (judged.pastEdge <= 0) return;
    const road = pointOnPath(path, where.u, 0, at).heading;
    const shift = -Math.sign(where.t) * judged.pastEdge;
    player.x += shift * Math.cos(road);
    player.z += shift * Math.sin(road);
    const turn = Math.atan2(Math.sin(road - player.heading), Math.cos(road - player.heading));
    // Reversing keeps its own heading: only a vehicle facing along the road is turned.
    if (Math.abs(turn) < Math.PI / 2) player.heading += Math.max(-EDGE_TURN * DT, Math.min(EDGE_TURN * DT, turn));
    world.edgeHeld = true;
    place();
  }

  /** Where the level judges a wrong road: the vehicle's middle has left its own road for another one. */
  function onAnotherRoad(): boolean {
    if (!judgesWrongArm || !paving.covers(player.x, player.z)) return false;
    widthsOnPath(path, where.u, widths);
    return where.t < -(widths.left + widths.shoulderLeft) || where.t > widths.right + widths.shoulderRight;
  }

  /** Farthest tyre edge right of centre, and past the firm edge. */
  function judgeTyres(): void {
    judged.rightOfCentre = -Infinity;
    judged.pastEdge = -Infinity;
    judged.rearPastEdge = -Infinity;
    judged.frontPastEdge = -Infinity;
    const sin = Math.sin(player.heading);
    const cos = Math.cos(player.heading);
    for (const [right, forward] of tyres) {
      wheel.pathIndex = player.pathIndex;
      wheel.roadIndex = player.roadIndex;
      const x = player.x + right * cos + forward * sin;
      const z = player.z + right * sin - forward * cos;
      locate(path, x, z, wheel);
      widthsOnPath(path, wheel.u, widths);
      const edge = wheel.t < 0 ? widths.left + widths.shoulderLeft : widths.right + widths.shoulderRight;
      judged.rightOfCentre = Math.max(judged.rightOfCentre, wheel.t);
      if (wheel.t <= 0 && within(yards, wheel.u)) continue;
      let past = Math.abs(wheel.t) - edge;
      // Past the edge of the line driven, a tyre may still be in a junction or on another arm.
      if (past > 0 && paving.covers(x, z)) past = 0;
      judged.pastEdge = Math.max(judged.pastEdge, past);
      if (forward === 0) judged.rearPastEdge = Math.max(judged.rearPastEdge, past);
      else judged.frontPastEdge = Math.max(judged.frontPastEdge, past);
    }
    // Sides and edges of the own road say nothing there: `wrongArm` is what speaks.
    if (onAnotherRoad()) judged.rightOfCentre = judged.pastEdge = judged.rearPastEdge = judged.frontPastEdge = -Infinity;
  }

  function judge(input: DriveInput, hornStarted: boolean, hit: boolean): void {
    judgeTyres();
    for (const actor of actors) {
      const seen = ruleActors.get(actor.state.id)!;
      seen.seenAt = actor.state.seenAt;
      seen.visible = actor.state.visible;
      seen.served = actor.state.served;
      seen.speed = actor.state.speed;
      seen.u = actor.u;
      seen.t = actor.t;
      seen.pace = Math.abs(actor.state.speed) || (actor.sent ? actor.cruise : 0);
      const dx = actor.state.x - player.x;
      const dz = actor.state.z - player.z;
      seen.ahead = dx * Math.sin(player.heading) - dz * Math.cos(player.heading);
      seen.right = dx * Math.cos(player.heading) + dz * Math.sin(player.heading);
      seen.present = !actor.gone && actor.state.phase !== 'tied';
      town.tracks.place(actor, seen);
    }
    const speed = Math.abs(player.speed);
    movement.step(player, DT);
    judged.rolled = movement.state.rolled;
    judged.time = world.time;
    judged.slowing = (judged.speed - speed) / DT;
    judged.speed = speed;
    judged.backSpeed = Math.max(0, -player.speed);
    judged.prevMoved = judged.moved;
    judged.prevBacked = judged.backed;
    if (stoppedFor >= STOPPED_AFTER) {
      judged.moved = 0;
      judged.backed = 0;
    } else if (player.speed > STOPPED_SPEED) {
      if (judged.moved === 0) judged.movedFrom = world.time;
      judged.moved += player.speed * DT;
      judged.backed = 0;
    } else if (player.speed < -STOPPED_SPEED) {
      if (judged.backed === 0) judged.movedFrom = world.time;
      judged.backed -= player.speed * DT;
      judged.moved = 0;
    }
    widthsOnPath(path, where.u, widths);
    judged.roadLeft = widths.left;
    judged.roadRight = widths.right;
    judged.t = where.t;
    judged.x = player.x;
    judged.z = player.z;
    judged.heading = player.heading;
    judged.roadHeading = pointOnPath(path, where.u, 0, at).heading;
    const off = isOffLeft();
    judged.joined = offLeft && !off;
    offLeft = off;
    judged.prevU = judged.u;
    if (course) followCourse(course, player.x, player.z, onCourseAt);
    judged.vSafe = world.sight.vSafe;
    judged.exitVisible = world.sight.exitVisible;
    judged.u = where.u;
    judged.inYard = within(yards, where.u);
    judged.toBend = lineU - where.u;
    judged.inBend = where.u >= lineU && where.u <= exitU;
    judged.steerInput = input.steer;
    judged.brake = player.brake;
    judged.stopped = stoppedFor >= STOPPED_AFTER;
    judged.contact = hit;
    judged.hornStarted = hornStarted;
    judged.shortHorn = shortHorn;
    habitContext.indicator = player.indicator;
    if (bay && player.handbrake && judged.stopped) world.parked = measure(bay, vehicle, player, movement.state);
    for (let i = 0; i < habits.length; i++) {
      if (!habitSkipped[i]) world.habits[i] = stepHabit(habits[i], habitStates[i], habitContext, habitTargets[i], habitAt[i]);
    }
    // The instructor's own braking is not the learner's mistake.
    if (inQuiet || stop.stage === 'braking') {
      pending = null;
      for (const state of world.ruleStates) {
        if (state.fired) continue;
        state.timer = 0;
        state.since = -1;
      }
      return;
    }
    for (let i = 0; i < rules.length; i++) {
      const mistake = stepRule(rules[i], world.ruleStates[i], judged, spans[i]);
      if (!mistake) continue;
      if (mistake.result !== 'rewind') {
        world.mistakes.push(mistake);
        world.events.push({ type: 'mistake', mistake });
      } else if (!pending) {
        pending = mistake;
        pendingSince = world.time;
        rewound = rules[i];
      } else if (causeRank(mistake.rule) < causeRank(pending.rule) || (pending.free && !mistake.free)) {
        pending = mistake;
        rewound = rules[i];
      }
    }
    if (pending && (world.time - pendingSince >= REWIND_AFTER || town.crossings.urgent())) {
      world.mistakes.push(pending);
      world.events.push({ type: 'mistake', mistake: pending });
      world.phase = 'rewind';
      if (!pending.free) world.rewinds++;
      rewoundU = where.u;
      pending = null;
    }
  }

  /** The other vehicle steps as usual, then the instructor's stop overrides where it went. */
  function stepTraffic(): void {
    for (const actor of actors) {
      const { u, t } = actor;
      const speed = actor.state.speed;
      stepActor(actor, town.tracks.contextOf(actor.spec, context), town.tracks.aheadOf(actor.spec, ahead), polygon, world.events, DT);
      if (stop.stage === 'braking' && actor.state.id === stop.actor) haltActor(actor, path, u, t, speed, conditions.brakeScale, DT);
    }
    changeLoad();
  }

  /** People getting on or down change what the vehicle carries. */
  function changeLoad(): void {
    for (const event of world.events) {
      if (event.type !== 'board' && event.type !== 'alight') continue;
      const load = actors.find((actor) => actor.state.id === event.actor)?.spec.load;
      if (load !== undefined) player.load = vehicle.loads?.findIndex((known) => known.id === load) ?? -1;
    }
  }

  /** Brakes both when a collision is about to happen; reports once both stand. */
  function watchForCollision(): void {
    if (stop.stage === 'braking') {
      const other = actorById(stop.actor)!;
      if (Math.abs(player.speed) > 0 || other.state.speed !== 0) return;
      stop.stage = 'stopped';
      world.events.push({ type: 'doubleStop', stage: 'stopped' });
      if (stop.fault === 'other') {
        // It gets out of the way, so both can drive on from here.
        other.state.after = 'passPlayer';
        other.sent = true;
      } else {
        world.phase = 'rewind';
        world.rewinds++;
      }
      return;
    }
    if (stopSpent || inQuiet || touching) return;
    const road = pointOnPath(path, where.u, 0, at).heading;
    learner.u = where.u;
    learner.t = where.t;
    learner.along = player.speed * Math.cos(player.heading - road);
    learner.across = player.speed * Math.sin(player.heading - road);
    learner.decel = learnerDecel(vehicle, player, conditions.brakeScale, conditions.slope);
    learner.lag = (vehicle.air?.ramp ?? 0) / 2;
    learner.time = world.time;
    for (const actor of actors) {
      // Its `u` is on its own track.
      if (actor.gone || actor.spec.track !== undefined || within(quiet, actor.u) || !onCourse(learner, actor, conditions.brakeScale, DT)) continue;
      judgeTyres();
      evidence.speed = Math.abs(player.speed);
      evidence.vSafe = world.sight.vSafe;
      evidence.rightOfCentre = judged.rightOfCentre;
      evidence.lookedLeft = Math.max(world.looks.last.leftMirror ?? -Infinity, world.looks.last.leftShoulder ?? -Infinity);
      evidence.lookedRight = Math.max(world.looks.last.rightMirror ?? -Infinity, world.looks.last.rightShoulder ?? -Infinity);
      evidence.lookedBack = ahead.lookedBack;
      report(stop, learner, actor, evidence);
      stopSpent = true;
      pending = null;
      world.events.push({ type: 'doubleStop', stage: 'brake' });
      return;
    }
  }

  function step(input: DriveInput): void {
    world.events.length = 0;
    if (world.phase !== 'driving') return;
    world.stepCount++;
    world.time = world.stepCount * DT;

    const indicator = player.indicator;
    const handbrake = player.handbrake;
    const hornStarted = signals(input);
    judged.signalled = player.indicator !== 'off' && player.indicator !== indicator;
    const { x, z, heading } = player;
    const facing = Math.cos(heading - pointOnPath(path, where.u, 0, at).heading);
    conditions.slope = Math.atan(slopeOnPath(path, where.u) * facing);
    conditions.limit = config.assisted ? Math.min(limit, world.sight.vSafe) : limit;
    if (player.selector === 'R') conditions.limit = Math.min(conditions.limit, backLimit);
    conditions.aim = null;
    if (config.pathHelp === 'full' && !within(yards, where.u)) {
      widthsOnPath(path, where.u, widths);
      aim.share = helpShare(where.u);
      // With the help gone the wheel is the driver's, and does not move the line for afterwards.
      if (aim.share === 1) helpT = Math.max(-widths.left, Math.min(widths.right, helpT + input.steer * HELP_RATE * DT));
      aim.lookahead = Math.max(AIM_NEAR, Math.min(pass!.aimFar ?? AIM_FAR, Math.abs(player.speed)));
      // Backing, the point it aims at is behind, on the same line.
      const reach = player.selector === 'R' ? -aim.lookahead : aim.lookahead;
      // On a left curve the front wheels run wide, toward the centre, so the line moves left by as much.
      const turn = pointOnPath(path, where.u + reach, 0, at).heading - pointOnPath(path, where.u, 0, at).heading;
      // A piece driven the other way counts its heading half a turn on, so whole turns are taken out.
      const bend = turn - 2 * Math.PI * Math.round(turn / (2 * Math.PI));
      const inward = Math.min(0, ((bend / reach) * vehicle.wheelbase ** 2) / 2);
      pointOnPath(path, where.u + reach, helpT + inward, at);
      const alpha = Math.atan2(at.x - x, z - at.z) - heading;
      aim.alpha = Math.atan2(Math.sin(alpha), Math.cos(alpha));
      conditions.aim = aim;
    }
    standOn();
    conditions.looksToExit = looksToExit();
    const wasStalled = player.stalled;
    stepVehicle(player, stop.stage === 'braking' ? holdPedals(held, input) : input, vehicle, conditions, DT, world.events);
    if (player.stalled && !wasStalled) world.events.push({ type: 'stall' });
    judged.parked = player.handbrake && !handbrake;
    place();
    cancelIndicator();
    inQuiet = within(quiet, where.u);
    if (inQuiet) holdAtEdge();

    ahead.door = player.door;
    ahead.stopped = Math.abs(player.speed) < STOPPED_SPEED;
    stoppedFor = ahead.stopped ? stoppedFor + DT : 0;
    ahead.stoppedFor = stoppedFor;
    ahead.time = world.time;
    ahead.reverseFor = player.selector === 'R' ? ahead.reverseFor + DT : 0;
    const back = world.looks.last.rear;
    ahead.lookedBack = back !== undefined && back >= world.time - ahead.reverseFor - 6;
    if (world.stepCount % SIGHT_EVERY === 0) look();
    sweepCells(sweep, path, blocking, eye, eyeU(), Math.ceil(CELL_ROWS / SIGHT_EVERY), world.sight);

    town.step({
      player, twoWheeler: vehicle.family === 'twoWheeler', time: world.time,
      front: where.u + front, rear: where.u - vehicle.rearOverhang, lastLooks: world.looks.last,
    });
    const rail = town.crossings.said();
    if (rail) world.events.push({ type: 'hint', text: rail });
    stepTraffic();
    const hit = contact(x, z, heading);
    const frontY = heightAhead(vehicle.wheelbase, where.t) - dipAt(holes, where.u + vehicle.wheelbase, where.t, tyres);
    const rearY = player.y - dipAt(holes, where.u, where.t, tyres);
    stepSuspension(suspension, player, vehicle, frontY, rearY, options.reducedMotion ?? false, DT);

    triggers.u = where.u;
    triggers.toBend = lineU - where.u;
    triggers.time = world.time;
    triggers.stoppedFor = stoppedFor;
    triggers.speed = player.speed;
    triggers.brake = player.brake;
    triggers.front = where.u + front;
    crossings.step(where.u + vehicle.wheelbase, player.speed);
    triggers.indicator = player.indicator;
    triggers.handbrake = player.handbrake;
    triggers.selector = player.selector;
    for (let i = 0; i < pass!.camera.length; i++) {
      const cue = pass!.camera[i];
      if (camerasFired[i] || !met(cue.at, triggers)) continue;
      camerasFired[i] = true;
      if (inQuiet && cue.view === 'reveal') continue;
      world.camera.view = cue.view;
      world.camera.locked = cue.lockUntil === 'exitVisible';
    }
    if (world.sight.exitVisible) world.camera.locked = false;
    for (let i = 0; i < pass!.beats.length; i++) {
      if (world.beatsFired[i] || (pass!.beats[i].chain && !world.beatsFired[i - 1]) || !met(pass!.beats[i].when, triggers)) continue;
      world.beatsFired[i] = true;
      if (pass!.beats[i].manualOnly && config.gearbox !== 'manual') continue;
      for (const action of pass!.beats[i].do) apply(action, spent[i] === true);
    }

    judge(input, hornStarted, hit);
    if (world.phase === 'driving') watchForCollision();
    if (stoppedFor >= STOPPED_AFTER) {
      for (const pose of standable) {
        const spot = pointOnPath(path, pathU(path, pose.piece, pose.s), pose.t, at);
        if (Math.hypot(player.x - spot.x, player.z - spot.z) < 1.5) stood.add(pose);
      }
    }
    atEnd.u = where.u;
    atEnd.front = where.u + front;
    atEnd.stopped = stoppedFor >= STOPPED_AFTER;
    const reached = ending.reached;
    const ended = ending.step(atEnd, player);
    const said = ending.reached > reached && pass!.ground?.hints?.[reached];
    if (said) world.events.push({ type: 'hint', text: said });
    const unmet = world.phase === 'driving' && !pending && needs.step(where.u, atEnd.front, atEnd.stopped, player.speed, actors);
    if (unmet) {
      // The stop the pass is for, so it goes by the rule that judges a box.
      const mistake: Mistake = { rule: 'missedStopBox', result: 'rewind', text: unmet, beganAt: world.time };
      rewound = null;
      world.mistakes.push(mistake);
      world.events.push({ type: 'mistake', mistake });
      world.phase = 'rewind';
      world.rewinds++;
      rewoundU = where.u;
    } else if (ended && world.phase === 'driving' && !pending) {
      world.phase = 'done';
      world.events.push({ type: 'sceneDone' });
    }
  }

  /** The rule's own restart, else the last restart point behind the mistake, else the pass's. */
  function restartPose(): Pose {
    if (rewound?.restart) return rewound.restart;
    if (ground) return ground.places[ending.reached - 1]?.stand ?? ground.start;
    let best = pass!.restart;
    let bestU = -Infinity;
    for (const pose of rewound ? (pass!.restarts ?? []) : []) {
      const u = pathU(path, pose.piece, pose.s);
      if (!pose.onceStood && u < rewoundU && u > bestU && !within(quiet, u)) {
        best = pose;
        bestU = u;
      }
    }
    // Stood there, so it is the latest point, unless one farther on has been passed.
    for (const pose of rewound ? stood : []) if (pathU(path, pose.piece, pose.s) >= bestU) best = pose;
    return best;
  }

  reset(ground?.start ?? pass.start);
  return {
    world,
    pass,
    rules: level.rules,
    path,
    help: aim,
    helpGoesIn() {
      const from = own[0]?.from;
      return config.pathHelp === 'full' && from !== undefined && from - HELP_FADE > where.u ? from - HELP_FADE - where.u : null;
    },
    blocking,
    ground,
    get reached() {
      return ending.reached;
    },
    course,
    onCourse: onCourseAt,
    town,
    progress: {
      get u() {
        return where.u;
      },
      lineU,
      exitU,
      endU,
    },
    step,
    restart() {
      world.attempt++;
      const fired = world.beatsFired;
      reset(restartPose(), true);
      spent = pass!.beats.map(({ when }, i) => (spent[i] || fired[i]) && 'at' in when && triggers.uAt(when.at) <= where.u);
      rewound = null;
    },
  };
}
