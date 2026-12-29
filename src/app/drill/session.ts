/**
 * A clutch drill in the game: one level file, one pass at a time, in a
 * manual car. It stands where the level session stands for main.ts.
 */
import { stuck } from '../stuck.ts';
import type { Input } from '../../input/index.ts';
import { AT_BITE, createDrill, type DrillState } from '../../sim/drill.ts';
import type { DriveInput, TextKey, View } from '../../sim/types.ts';
import { biteFeel, clutchShare } from '../../sim/vehicle/clutch.ts';
import { steerInputFor } from '../../sim/vehicle/steering.ts';
import { gearAdvice } from '../../sim/vehicle/shift.ts';
import { createSim, DT, type Sim } from '../../sim/world.ts';
import { showDrills } from '../../ui/drill/index.tsx';
import type { ControlId } from '../../ui/hud/controls.ts';
import type { Ui } from '../../ui/index.ts';
import type { I18n } from '../i18n.ts';
import type { SessionEvent, SessionOptions, Snapshot } from '../levelSession.ts';
import { loadLevel, type LoadedLevel } from '../loader.ts';
import type { Settings } from '../save.ts';
import { createFeel } from './feel.ts';

const DRILLS = ['clutch-1', 'clutch-2', 'clutch-3', 'clutch-4', 'clutch-5'];
/** Radians the nose rises at full feel. */
const NOSE = 0.012;
/** Share of the clutch that holds either car on the drill's hill. The bite is felt well before it, and rolls back. */
const HOLDS = 0.2;

interface DrillOptions {
  ui: Ui;
  i18n: I18n;
  settings: Settings;
  input: Input;
  stage: SessionOptions['stage'];
  sound: NonNullable<SessionOptions['sound']>;
  canvas: HTMLElement;
  /** A tap on the list: sound may start from here. */
  onPick(): void;
  /** Ids of the drills finished before. */
  finished(): readonly string[];
  onFinished(id: string): void;
}

export async function createDrillSession(options: DrillOptions) {
  const { ui, i18n, settings, input, stage, sound } = options;
  const drills: LoadedLevel[] = await Promise.all(DRILLS.map(loadLevel));
  const snapshot = (): Snapshot => ({
    player: { x: 0, y: 0, z: 0, heading: 0, steer: 0, pitch: 0, roll: 0, heave: 0 },
    actors: [],
  });
  const before = snapshot();
  const after = snapshot();
  const reduced = (): boolean => ui.hud.element.closest<HTMLElement>('.vd-ui')?.dataset.motion === 'off';
  const feel = createFeel(settings, reduced, () => [options.canvas, ui.hud.element.querySelector<HTMLElement>('.hud-middle')]);
  let index = 0;
  let pass = 0;
  let run: Sim;
  let judge: ReturnType<typeof createDrill>;
  let phase: 'ready' | 'driving' | 'done' = 'ready';
  let paused = false;
  let listed = true;
  let view: View = 'tilted';
  let hint: TextKey | null = null;

  const level = () => drills[index]!.level;
  const handbrakeOn = (): boolean => level().drill!.handbrake?.includes(run.pass.id) ?? false;

  function keep(to: Snapshot): void {
    Object.assign(to.player, run.world.player);
    to.actors.length = run.world.actors.length;
    run.world.actors.forEach((actor, i) => Object.assign((to.actors[i] ??= { ...actor }), actor));
  }

  const panel = showDrills(ui.hud.element.parentElement!, {
    i18n,
    drills: drills.map(({ level }) => ({ id: level.id, title: level.title, note: level.errand })),
    finished: options.finished,
    pick(at) {
      options.onPick();
      load(at, 0);
    },
    again: () => load(index, pass),
    list: () => list(),
    back: () => void (location.search = ''),
  });

  function next(): void {
    if (pass + 1 < level().passes.length) load(index, pass + 1);
    else if (index + 1 < drills.length) load(index + 1, 0);
    else list();
  }

  /** The control of the step the driver is at. */
  function lit(input: DriveInput | null): ControlId | null {
    const { player, vehicle } = run.world;
    const down = (input?.clutch ?? 0) > 0.9;
    if (player.stalled) return down ? null : 'clutch';
    if (player.gear === 0) return down ? 'gearKnob' : 'clutch';
    const { goal } = level().drill!;
    const footOnly = level().drill!.footOnly?.includes(run.pass.id) ?? false;
    const atBite = biteFeel(player, vehicle) >= AT_BITE;
    const standing = Math.abs(player.speed) < 0.3;
    const holds = goal === 'bite' || clutchShare(player.clutch, vehicle.bite) >= HOLDS;
    if (atBite && holds && standing && player.handbrake) return 'handbrake';
    if (footOnly && standing && (input?.brake ?? 0) > 0 && atBite) return 'accelerator';
    if (!standing) return clutchShare(player.clutch, vehicle.bite) < 1 && goal !== 'crawl' ? 'clutch' : null;
    // A little accelerator before the clutch comes up, except where the bite is all that is asked.
    if (goal !== 'bite' && !footOnly && !input?.throttle && !atBite) return 'accelerator';
    return atBite && goal === 'bite' ? null : 'clutch';
  }

  /** What is in the way comes first; the stall line goes once the car is under way. */
  function lineNow(input: DriveInput | null, state: DrillState): { key: TextKey } | null {
    const { player } = run.world;
    // The last word is the end of the drill, not a step of it.
    if (state.done) return state.line ? { key: state.line } : null;
    const held = stuck(player, 'manual', input?.throttle ?? 0);
    // Once the engine runs again the stall is no longer the news.
    const again = state.line === 'drill.stalled' && !player.stalled;
    const running = Math.abs(player.speed) > 0.3 ? null : ('drill.engine_on' as const);
    // At the bite a hand brake still on is the next step, not a fault.
    const { bite } = run.world.vehicle;
    const atBite = handbrakeOn() && player.handbrake && biteFeel(player, run.world.vehicle) >= AT_BITE && clutchShare(player.clutch, bite) >= HOLDS;
    // Where the drill starts with the hand brake on, it being on is no fault.
    const way = held?.glow === 'handbrake' && handbrakeOn() ? null : held;
    const blocked = way?.glow === 'handbrake' ? way.line : null;
    // The hand brake's line is done once it is off.
    const after = phase === 'driving' && handbrakeOn() && !player.handbrake ? 'drill.clutch_up_slowly' : hint;
    const key = atBite ? 'drill.bite_off' : (blocked ?? (again ? running : state.line) ?? way?.line ?? after);
    return key ? { key } : null;
  }

  function show(input: DriveInput | null, state: DrillState): void {
    const { player, vehicle, time } = run.world;
    ui.hud.update({
      time,
      kmh: player.speed * 3.6,
      steer: input?.steer ?? 0,
      road: steerInputFor(vehicle, player.steer, player.speed),
      throttle: input?.throttle ?? 0,
      clutch: input?.clutch ?? 0,
      // A manual in no gear is in neutral, whatever the untouched selector says.
      selector: player.gear === 0 ? 'N' : player.selector,
      gear: player.gear,
      indicator: player.indicator,
      hint: lineNow(input, state),
      glow: phase === 'done' ? null : lit(input),
      stalled: player.stalled,
      advice: gearAdvice(player, vehicle),
      viewLocked: false,
      // The end of a drill is offered like the end of a level.
      offer: phase === 'done' ? 'carryOn' : null,
      controls: phase === 'done' ? ['pause'] : undefined,
    });
    const share = player.gear === 0 ? 0 : clutchShare(player.clutch, vehicle.bite);
    panel.update({
      rolledCm: state.rolledCm,
      limitCm: level().drill!.rolledCm ?? 30,
      stops: state.stops,
      of: level().drill!.stops ?? 0,
      done: phase === 'done',
      standing: player.speed === 0,
      pedal: input?.clutch ?? 0,
      share,
    });
  }

  function load(at: number, which: number): void {
    index = at;
    pass = which;
    const { level, roads } = drills[index]!;
    run = createSim(
      {
        levelId: level.id, pass: level.passes[pass]!.id, variant: 'alone', seed: 1,
        vehicle: level.defaults.vehicle, gearbox: 'manual', pathHelp: 'full', assisted: false,
      },
      level,
      roads,
    );
    judge = createDrill(level.drill!, run);
    const first = run.pass.beats[0]?.do[0];
    hint = first && 'hint' in first ? first.hint : null;
    phase = 'ready';
    paused = false;
    listed = false;
    view = 'tilted';
    input.reset(handbrakeOn());
    ui.close();
    ui.hud.reset();
    ui.hud.setVisible(true);
    sound.stop();
    stage.load(run);
    keep(before);
    keep(after);
    panel.open(level.title);
    show(null, judge.state);
  }

  function list(): void {
    listed = true;
    input.release();
    sound.stop();
    feel.step(0, DT);
    ui.hud.setVisible(false);
    panel.list();
  }

  /** The car is held until the driver takes it: by the brake where the drill wants the foot brake. */
  const taken = (drive: DriveInput): boolean => {
    if (level().drill!.footOnly?.includes(run.pass.id)) return drive.brake > 0;
    return drive.clutch > 0 || drive.brake > 0 || drive.throttle > 0 || drive.gear !== null;
  };

  load(0, 0);
  list();

  return {
    step(): void {
      if (paused || listed) return;
      const drive = input.read(DT);
      if (phase === 'ready' && taken(drive)) phase = 'driving';
      keep(before);
      if (phase !== 'ready') {
        run.step(drive);
        judge.step(drive, DT);
        if (judge.state.done && phase !== 'done') {
          phase = 'done';
          if (pass === level().passes.length - 1) options.onFinished(level().id);
        }
        sound.step(run.world);
      }
      keep(after);
      const felt = biteFeel(run.world.player, run.world.vehicle);
      feel.step(phase === 'ready' ? 0 : felt, DT);
      if (!reduced() && phase !== 'ready') after.player.pitch += NOSE * felt;
      ui.hud.look(drive.look);
      show(drive, judge.state);
      // The end of the practice road, or off it: the same drill again.
      if (run.world.phase !== 'driving' && !judge.state.done) load(index, pass);
    },
    draw(alpha: number, dt: number): void {
      stage.draw(before, after, paused ? 1 : alpha, view, run.world, dt);
    },
    on(event: SessionEvent): void {
      if (event.type === 'pause' && !listed) {
        paused = true;
        input.release();
        sound.setPaused(true);
        ui.showPause({ title: level().title, noted: [] });
      } else if (event.type === 'offer' && phase === 'done' && !listed) next();
      else if (event.type === 'resume') {
        paused = false;
        sound.setPaused(false);
      } else if (event.type === 'restart' && !listed) load(index, pass);
      else if (event.type === 'leave') list();
      else if (event.type === 'view') view = view === 'tilted' ? 'driver' : 'tilted';
    },
    pause(): void {
      this.on({ type: 'pause' });
    },
    get paused(): boolean {
      return paused;
    },
    get listed(): boolean {
      return listed;
    },
    get run(): Sim {
      return run;
    },
    get drill(): DrillState {
      return judge.state;
    },
  };
}
