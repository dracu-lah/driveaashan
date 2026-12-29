/**
 * The picture of a scene: joins the renderer, the scene and its scenery,
 * cameras, mirrors and the hands and feet view to the session.
 */
import type { Recorded } from '../../render/town/sheet.ts';
import { type Fog, type Mesh, type Object3D, Vector3 } from 'three';
import { createCameras, GLIDE_SECONDS, revealAhead, revealed, type CarView } from '../../render/player/cameras.ts';
import { looksOf } from '../../render/cast/drawn.ts';
import { aimClip } from '../../render/player/clipLens.ts';
import { createControlsView, type ControlsView } from '../../render/player/controlsView.ts';
import { createGreyScene } from '../../render/greyScene.ts';
import { createMirrors, type OpenMirrors } from '../../render/player/mirrors.ts';
import { lookSide, type Side } from '../../render/player/peek.ts';
import type { RideLook } from '../../render/player/playerBike.ts';
import { createRain } from '../../render/road/rain.ts';
import { createRenderer, type Quality } from '../../render/renderer.ts';
import { DAYLIGHT } from '../../render/palette.ts';
import { loadVehicle, vehiclePart } from '../../render/vehicles/index.ts';
import { pointOnPath } from '../../sim/path.ts';
import { frontReach } from '../../sim/vehicle/shape.ts';
import { slopeAt } from '../../sim/road/surface.ts';
import { createBlocking, lineClear } from '../../sim/sight.ts';
import type { ActorState, RuleType, PlayerState, View, World } from '../../sim/types.ts';
import type { CoachView } from '../../ui/index.ts';
import type { Sim } from '../../sim/world.ts';
import type { Moment, Snapshot, Stage } from '../levelSession.ts';
import { BUSY_SCENES, busyCast, type SceneKind } from '../../sim/busy.ts';
import { levelScenery } from './dressing.ts';
import { SEATS } from '../replay.ts';
import { createSightState } from '../../sim/sight.ts';
import { createMarks } from './marks.ts';
import { addPathScenery } from './pathScenery.ts';

/** How far ahead the driver view looks into a bend. */
/** Somebody this near ahead is behind the roof of a bus or lorry, m. */
const ROOF_HIDES = 30;
/** How much further up the screen the car is drawn while the camera looks over something. */
const OVER_UP = 0.12;
const LOOK_AHEAD = 12;
/** The tilted view draws the car this much higher (share of the screen), clear of the speed and buttons. */
const TILTED_UP = 0.12;
/** The rider's bars, hands and mirrors sit low, so their picture is drawn higher, clear of the buttons. */
const RIDER_UP = 0.2;
/** Reversing, or with someone close behind, more of the ground behind must stay above the buttons. */
const BACK_UP = 0.24;
/** The same on an upright screen, where the mirrors take the upper middle. */
const NARROW_UP = 0.08;
const NARROW_ZOOM = 0.7;
/** A long vehicle backing into a yard: wider, so the bay and whoever calls stay above the buttons. */
const YARD_ZOOM = 0.75;
/** A road user this near behind counts as close, metres. */
const BEHIND = 15;
/** Standing with one this close behind, as on a hill, it too must be clear of the buttons. */
const CLOSE_BEHIND = 8;
const CLOSE_UP = 0.31;
/**
 * Standing with the handbrake on, the speed and its button stack up in the middle of the bottom
 * edge: the own vehicle and its bay go above them.
 */
const PARKED_UP = 0.31;
/** From straight above the car would lie under the speed and the buttons. */
const TOP_UP = 0.22;

/** A reveal with no card under it is framed into this share of the height, this far down, clear of the line at the top. */
const REVEAL_ROOM = 0.74;
const REVEAL_DOWN = -0.22;

const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const turn = (a: number, b: number, k: number): number => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

interface StageOptions {
  quality: Quality;
  ratio?: number;
  /** The open mirrors and where the HUD has put their frames. */
  mirrors(): OpenMirrors;
  /** False while a menu or card covers the drive. */
  driving(): boolean;
  /** The start screen is up, with the parked car behind it. */
  title(): boolean;
  reducedMotion(): boolean;
  /** The side a look is held to now. */
  held?(): Side;
  /** "Watch me once" is running: it is seen from one camera. */
  watching(): boolean;
  /** The "brighter night" setting. */
  brightNight?(): boolean;
  /** A two-wheeler's brakes, throttle, foot and look; absent in a car. */
  ride?(): RideLook | undefined;
  /** Where and how the gear coach wants the hands and feet drawn. */
  coach(): CoachView;
  onContext(lost: boolean): void;
  /** A vehicle's own file did not load, so there is no scene to draw. */
  failed(): void;
}

export function createStage(canvas: HTMLCanvasElement, options: StageOptions) {
  const renderer = createRenderer(canvas, options.quality, { ratio: options.ratio, onContext: options.onContext });
  const here = { x: 0, y: 0, z: 0, heading: 0 };
  let limbs: ControlsView;
  let grey: ReturnType<typeof createGreyScene> | undefined;
  let mirrors: ReturnType<typeof createMirrors> | undefined;
  let marks: ReturnType<typeof createMarks>;
  let rain: ReturnType<typeof createRain> | undefined;
  let beside: ReturnType<typeof addPathScenery> | undefined;
  let cameras: ReturnType<typeof createCameras>;
  let covered = false;
  /** The level's solid things, to ask what the camera cannot see past. */
  let walls: ReturnType<typeof createBlocking> | undefined;
  let run: Sim;
  /** Lines from outside the level, such as a friend's way. */
  let extra: Object3D | null = null;
  let player: PlayerState;
  let actors: ActorState[] = [];
  let busy = true;
  let loads = 0;
  let firstShown: () => void;
  const shown = new Promise<void>((done) => (firstShown = done));
  let revealing = false;
  let framed: ActorState | null = null;
  let mattering: RuleType | undefined;
  /** The line or box the mistake was about, where nobody is framed. */
  let thing: { x: number; y: number; z: number } | null = null;
  /** No road is shaded as hidden: it is hidden from the player, not from the one now looking. */
  const clear = createSightState();
  clear.cells.fill(1);
  // The window of rows starts past any road, and what lies before it counts as seen.
  clear.from = 1e7;
  /** Ids of the road users the busy road's lesson is about. */
  const lesson = new Set<string>();
  let raised = TILTED_UP;
  let zoom = 1;
  /** A clip is being watched: from the driver's seat, wide enough to see the sides. */
  let clipped = false;

  const followed = (within = BEHIND): boolean =>
    actors.some((actor) => {
      const ahead = (actor.x - player.x) * Math.sin(player.heading) - (actor.z - player.z) * Math.cos(player.heading);
      return actor.visible && ahead < 0 && Math.hypot(actor.x - player.x, actor.z - player.z) < within;
    });

  /** Parked vehicles and waiting people stand there before the first step has looked for them. */
  const standing = (world: World): void => {
    if (world.time > 0) return;
    for (let i = 0; i < actors.length; i++) actors[i]!.visible ||= world.actors[i]!.phase !== 'tied' && world.actors[i]!.speed === 0;
  };

  /** Draws the picture into the part of the screen that nothing covers. */
  function frameView(dt: number): void {
    const { clientWidth, clientHeight } = canvas;
    const frozen = cameras.view === 'reveal' || cameras.view === 'other';
    const under = frozen ? '.screen-rewind, .screen-replay, .screen-stop' : cameras.view === 'title' ? '.screen-start' : null;
    const card = under && document.querySelector(under);
    const open = cameras.view === 'reveal' && !card;
    const clear = card
      ? Math.max(0.35 * clientHeight, card.getBoundingClientRect().top)
      : clientHeight * (open ? REVEAL_ROOM : 1);
    const seat = run.world.vehicle.steering === 'bars' ? RIDER_UP : 0;
    // An upright screen has no room at the sides: reversing, it looks wider, with the car below the mirrors.
    const narrow = cameras.view === 'tilted' && player.selector === 'R' && clientWidth < clientHeight;
    const yard = cameras.view === 'tilted' && player.selector === 'R' && run.world.vehicle.family === 'heavy' && !!run.ground;
    zoom += ((narrow ? NARROW_ZOOM : yard ? YARD_ZOOM : 1) - zoom) * Math.min(1, dt * 6);
    cameras.camera.zoom = zoom;
    const view = cameras.view;
    const parked = player.handbrake && Math.abs(player.speed) < 0.5 && view === 'tilted' ? PARKED_UP : 0;
    const usual = narrow ? NARROW_UP : cameras.view === 'tilted' ? (Math.abs(player.speed) < 1 && followed(CLOSE_BEHIND) ? CLOSE_UP : player.selector === 'R' || followed() ? BACK_UP : TILTED_UP) : cameras.view === 'driver' ? seat : view === 'top' ? TOP_UP : open ? REVEAL_DOWN : 0;
    const goal = Math.max(parked, usual);
    // Looking down from higher, the car sinks towards the buttons.
    raised += (goal + (cameras.view === 'tilted' && covered ? OVER_UP : 0) - raised) * Math.min(1, dt * 6);
    cameras.camera.aspect = clientWidth / clear;
    cameras.camera.setViewOffset(clientWidth, clear, 0, raised * clientHeight, clientWidth, clientHeight);
  }

  /**
   * True where a building stands between the usual camera and the car, or a tall vehicle's own
   * roof would cover somebody stopped close ahead.
   */
  const hides = (from: PlayerState): boolean =>
    !lineClear(walls!, { ...cameras.low, heading: 0 }, from.x, from.y + 1, from.z) ||
    (run.world.vehicle.family === 'heavy' && (marks.boxAhead(run.progress.u + frontReach(run.world.vehicle)) || actors.some((actor) => {
      const ahead = (actor.x - from.x) * Math.sin(from.heading) - (actor.z - from.z) * Math.cos(from.heading);
      const beside = (actor.x - from.x) * Math.cos(from.heading) + (actor.z - from.z) * Math.sin(from.heading);
      return actor.visible && ahead > 0 && ahead < ROOF_HIDES && Math.abs(beside) < 2.5;
    })));

  /** The nearest of the lesson's road users that the driver can see in front. */
  function firstAhead(): ActorState | null {
    let best: ActorState | null = null;
    let least = Infinity;
    for (let i = 0; i < actors.length; i++) {
      const actor = actors[i]!;
      if (!actor.visible || !lesson.has(actor.id)) continue;
      const ahead = (actor.x - player.x) * Math.sin(player.heading) - (actor.z - player.z) * Math.cos(player.heading);
      if (ahead <= 0 || ahead >= least) continue;
      least = ahead;
      best = actor;
    }
    return best;
  }

  function camera(view: View | 'walk', dt: number, seat?: number): void {
    const { world, path, progress } = run;
    const title = options.title();
    const next = title ? 'title' : seat !== undefined ? 'other' : ((view === 'valley' || view === 'reverse' ? 'tilted' : view) as CarView);
    cameras.setStill(options.reducedMotion());
    if (seat !== undefined) sit(seat);
    // To and from another's eyes is a cut: a flight between them would say where to look.
    cameras.setView(next, title || next === 'other' || cameras.view === 'other', cameras.view === 'title' ? GLIDE_SECONDS : undefined);
    const road = world.roads[player.piece]!;
    const bend = pointOnPath(path, progress.u + LOOK_AHEAD, 0, here).heading - player.heading;
    const slope = slopeAt(road, player.s, player.rev);
    if (clipped) {
      aimClip(cameras.camera, world.vehicle, player, slope, Math.atan2(Math.sin(bend), Math.cos(bend)), canvas.clientWidth, canvas.clientHeight);
      clearAir(dt);
      return;
    }
    // A yard with a line to ride is seen from one side, or the picture spins in the 8.
    const fixed = run.course ? pointOnPath(path, progress.u, 0, here).heading : undefined;
    const gate = marks.gateAhead(player);
    // The page moves its line off a height board (`hint.css`).
    if (gate) canvas.dataset.board = '';
    else delete canvas.dataset.board;
    cameras.setSubject(gate ?? (lesson.size ? firstAhead() : null));
    covered = hides(player);
    cameras.setBlocked(covered);
    cameras.setLook(lookSide(world.looks.last, world.time, options.held?.() ?? 0));
    cameras.update(dt, player, slope, Math.atan2(Math.sin(bend), Math.cos(bend)), fixed);
    frameView(dt);
    clearAir(dt);
  }

  function sit(seat: number): void {
    const actor = actors[seat]!;
    const eye = SEATS[actor.type]!;
    cameras.setSeat(
      actor.x + eye.ahead * Math.sin(actor.heading),
      actor.y + eye.height,
      actor.z - eye.ahead * Math.cos(actor.heading),
    );
  }

  /** From high above the haze would wash out what the reveal shows, so it draws back. */
  function clearAir(dt: number): void {
    const fog = grey!.scene.fog as Fog;
    const { near, far } = DAYLIGHT.fog;
    const goal = cameras.view === 'reveal' ? far : near;
    fog.near += (goal - fog.near) * Math.min(1, dt * 6);
    fog.far = fog.near + far - near;
  }

  const main = (): void => renderer.draw(grey!.scene, cameras.camera);

  function resize(): void {
    const { clientWidth, clientHeight } = canvas;
    renderer.resize(clientWidth, clientHeight);
    cameras?.resize(clientWidth / clientHeight);
    if (!busy) main();
  }
  new ResizeObserver(resize).observe(canvas);

  /** The last picture of the old scene, held until the new one can be drawn: no empty sky between two. */
  const still = document.createElement('canvas');
  still.className = 'still';
  still.hidden = true;
  canvas.after(still);

  function holdPicture(): void {
    main();
    still.width = canvas.width;
    still.height = canvas.height;
    still.getContext('2d')!.drawImage(canvas, 0, 0);
    still.hidden = false;
  }

  function unload(): void {
    mirrors?.dispose();
    grey?.scene.traverse((o) => (o as Mesh).geometry?.dispose());
    beside?.dispose();
  }

  const stage: Stage = {
    load(next) {
      if (grey && !busy) holdPicture();
      busy = true;
      delete canvas.dataset.ready;
      const load = ++loads;
      const { model, gearControl } = next.world.vehicle;
      const wait = loadVehicle(model);
      if (wait) {
        void wait.then(
          () => load === loads && stage.load(next),
          () => {
            if (load !== loads) return;
            still.hidden = true;
            options.failed();
          },
        );
        return;
      }
      if (grey) unload();
      run = next;
      const { world, path } = run;
      // Banks and walls are the scenery's to draw, parked vehicles the marks'.
      const outlines = world.outlines.filter((o) => o.type === 'building');
      const wet = world.weather === 'rain';
      const lowSun = levelScenery(world.level.id).lowSun?.includes(world.config.variant);
      const looks = world.level.id === 'busy' ? busyCast(run.pass.id) : looksOf(run.pass, world.config.variant);
      grey = createGreyScene({ path, outlines, vehicle: world.vehicle, actors: world.actors, looks, picture: world.level.picture, rain: wet, lowSun, town: run.town });
      if (extra) grey.scene.add(extra);
      beside = addPathScenery(grey.scene, run);
      lesson.clear();
      if (world.level.id === 'busy') {
        for (const kind of run.pass.id.split('+')) for (const id in BUSY_SCENES[kind as SceneKind].cast) lesson.add(id);
      }
      rain = wet ? createRain() : undefined;
      if (rain) grey.scene.add(rain.mesh);
      marks = createMarks(grey.scene, run);
      mirrors = createMirrors({
        renderer, scene: grey.scene, car: grey.car, cabin: grey.cabin, others: grey.others, roadMirror: marks.roadMirror,
      });
      limbs = (vehiclePart(model)?.controls ?? createControlsView)(gearControl);
      cameras = createCameras(world.vehicle, options.reducedMotion());
      walls = createBlocking(world.outlines);
      player = { ...world.player };
      actors = world.actors.map((actor) => ({ ...actor }));
      standing(world);
      revealing = false;
      raised = TILTED_UP;
      // Sizing the canvas empties it, so only the first scene does.
      if (load === 1) resize();
      else cameras.resize(canvas.clientWidth / canvas.clientHeight);
      // The first picture is already the driving view: from above, the own vehicle hid behind the buttons.
      camera('tilted', 0);
      grey.update(player, actors, world.sight, false, false, 0, options.ride?.());
      marks.place(world);
      void mirrors.warmUp([cameras.camera]).then(() => {
        if (load !== loads) return;
        renderer.newScene();
        busy = false;
        main();
        still.hidden = true;
        canvas.dataset.ready = 'true';
        firstShown();
      });
    },
    draw(before: Snapshot, after: Snapshot, alpha: number, view: View | 'walk', world: World, dt: number, moment?: Moment, seat?: number, recorded?: Recorded) {
      if (busy) return;
      Object.assign(player, world.player);
      const a = before.player;
      const b = after.player;
      player.x = lerp(a.x, b.x, alpha);
      player.y = lerp(a.y, b.y, alpha);
      player.z = lerp(a.z, b.z, alpha);
      player.heading = turn(a.heading, b.heading, alpha);
      player.steer = lerp(a.steer, b.steer, alpha);
      player.pitch = lerp(a.pitch, b.pitch, alpha);
      player.roll = lerp(a.roll, b.roll, alpha);
      player.heave = lerp(a.heave, b.heave, alpha);
      for (let i = 0; i < actors.length; i++) {
        const actor = Object.assign(actors[i]!, world.actors[i]);
        const from = before.actors[i]!;
        const to = after.actors[i]!;
        actor.x = lerp(from.x, to.x, alpha);
        actor.y = lerp(from.y, to.y, alpha);
        actor.z = lerp(from.z, to.z, alpha);
        actor.heading = turn(from.heading, to.heading, alpha);
        actor.visible = to.visible;
      }
      standing(world);
      if (view === 'reveal' && !revealing) {
        mattering = moment ? undefined : (world.mistakes.find((m) => m.result === 'rewind') ?? world.mistakes[0])?.rule;
        const rule = mattering;
        framed = revealed(player, actors, !!moment, rule);
        thing = moment ? null : marks.mattered(rule, run.progress.u, player);
        // What touched is the cause, whoever else stands near.
        if (rule === 'contact' && thing) framed = null;
        // A rider's yard lies beside the road the path runs on, so their own heading says where ahead is.
        const rider = !moment && run.world.vehicle.steering === 'bars';
        const ahead = revealAhead(!!moment, rider);
        const at = framed ?? thing ?? (rider
          ? { x: player.x + ahead * Math.sin(player.heading), y: player.y, z: player.z - ahead * Math.cos(player.heading) }
          : pointOnPath(run.path, (moment?.u ?? run.progress.u) + ahead, 0, here));
        // A hen is a few pixels from a height that holds the car too: it is looked at alone.
        cameras.setReveal(at.x, at.y, at.z, !!moment && framed?.type === 'animal');
      }
      revealing = view === 'reveal';
      camera(options.watching() ? 'tilted' : view, dt, seat);
      const ride = options.ride?.();
      const theirs = cameras.view === 'other';
      grey!.update(player, actors, theirs ? clear : (moment?.sight ?? world.sight), !clipped && cameras.inside, cameras.view === 'reveal' || theirs, dt, ride, options.brightNight?.(), recorded);
      // Nobody sees their own vehicle from inside it, nor the shading of what the player cannot see.
      if (theirs) grey!.others[seat!]!.model.visible = false;
      beside!.step(world.time, player, cameras.camera);
      marks.place(world);
      // With nobody framed, a rider is shown what was nearly or in fact run over.
      const crossed = !framed && !thing && world.vehicle.steering === 'bars' ? marks.nearProp(player) : null;
      marks.outline(revealing && !theirs ? (framed ?? thing ?? crossed) : null, mattering, run.progress.u, cameras.camera);
      marks.point(theirs ? player : null, world.vehicle.height, cameras.camera);
      rain?.update(cameras.camera, dt);
      const open = options.driving() ? options.mirrors() : {};
      mirrors!.prepare(performance.now(), actors, open, !clipped && cameras.inside, player.selector === 'R');
      main();
      mirrors!.show(open);
      const coach = options.coach();
      if (coach.visible) {
        limbs.update(coach.pose, ride);
        renderer.inset(limbs.scene, limbs.camera, coach.rect!);
      }
    },
  };

  return {
    ...stage,
    /** Set before `load`, and cleared when the clips are left. */
    clip(on: boolean): void {
      clipped = on;
    },
    show(object: Object3D | null): void {
      extra?.removeFromParent();
      extra = object;
      if (object) grey?.scene.add(object);
    },
    /** Where a world point is drawn, in CSS pixels of the canvas, for the browser tests. */
    project(x: number, y: number, z: number): [number, number] {
      const at = new Vector3(x, y, z).project(cameras.camera);
      return [((at.x + 1) / 2) * canvas.clientWidth, ((1 - at.y) / 2) * canvas.clientHeight];
    },
    /** Settles when the first scene is on screen. */
    shown,
    get busy() {
      return busy;
    },
    accept: renderer.frame,
    /** What to save on the phone for the next visit. */
    get settled() {
      return renderer.settled;
    },
    stats: renderer.stats,
    /** For tests: where things land in the picture. */
    get camera() {
      return cameras.camera;
    },
    /** What is in the picture, for tests. */
    names(): string[] {
      const found = new Set<string>();
      grey?.scene.traverse((o) => void (o.name && found.add(o.name)));
      return [...found];
    },
    mirrorStats: () => mirrors?.stats(),
  };
}
