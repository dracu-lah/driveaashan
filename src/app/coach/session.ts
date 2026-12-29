/**
 * The brake-only drives. It stands where the level session stands for main.ts,
 * as the clutch drills do; the signal notebook needs no road and lives in the UI.
 */
import { ACT_OF_RULE } from '../../sim/cards.ts';
import type { Mistake, View } from '../../sim/types.ts';
import { createSim, DT, type Sim } from '../../sim/world.ts';
import { showCoach } from '../../ui/coach/index.tsx';
import type { Ui } from '../../ui/index.ts';
import { JOKES, ROUNDS, sayippuDrives } from '../coachSayippu.ts';
import type { I18n } from '../i18n.ts';
import type { HudValues, SessionEvent, SessionOptions } from '../levelSession.ts';
import { loadLevel, type LoadedLevel } from '../loader.ts';
import { nextTime } from '../nextTime.ts';
import { createReveal } from '../reveal.ts';
import type { Settings } from '../save.ts';
import { copy, snapshot } from '../snapshot.ts';

/** Seconds of braking before he says something about it. */
const HELD = 4;

export interface CoachOptions {
  ui: Ui;
  i18n: I18n;
  settings: Settings;
  input: SessionOptions['input'];
  stage: SessionOptions['stage'];
  sound: NonNullable<SessionOptions['sound']>;
  /** A tap on the first screen: sound may start from here. */
  onStart(): void;
}

export async function createCoachSession(options: CoachOptions) {
  const { ui, i18n, settings, input, stage, sound } = options;
  const loaded = new Map<string, LoadedLevel>();
  for (const id of new Set(ROUNDS.map((r) => r.level))) loaded.set(id, await loadLevel(id));
  const before = snapshot();
  const after = snapshot();
  const values: HudValues = {
    time: 0, kmh: 0, steer: 0, throttle: 0, selector: 'D', gear: 0, indicator: 'off', clutch: 0, stalled: false,
    advice: null, hint: null, glow: null, offer: null, viewLocked: false, roadMirror: false,
  };
  let index = 0;
  let run: Sim;
  let reveal = createReveal();
  let driving = false;
  let paused = false;
  /** The brake was pressed this round. */
  let braked = false;
  /** Seconds the brake has been held without a break. */
  let held = 0;
  /** Cards dealt, for a new joke on each. */
  let lates = 0;
  let view: View = 'tilted';

  function load(at: number): void {
    index = at;
    const round = ROUNDS[index]!;
    const { level, roads } = loaded.get(round.level)!;
    run = createSim(
      { levelId: level.id, pass: round.pass, variant: round.variant, seed: 1, vehicle: level.defaults.vehicle, gearbox: 'auto', pathHelp: 'full', assisted: false },
      level,
      roads,
    );
    reveal = createReveal();
    stage.load(run);
    input.reset();
    sound.stop();
    view = run.pass.camera[0]?.view ?? 'tilted';
    copy(before, run.world.player, run.world.actors);
    copy(after, run.world.player, run.world.actors);
    values.hint = null;
    values.kmh = values.time = 0;
  }

  /** Sets him going on this round's road. */
  function start(at: number): void {
    load(at);
    driving = true;
    braked = false;
    held = 0;
    values.hint = { key: 'coach.start' };
    screen.close();
    ui.hud.setVisible(true);
    ui.hud.update(values);
  }

  /** The car stands, or the round is over: a screen takes the place of the pedal. */
  function end(): void {
    driving = false;
    input.release();
    sound.stop();
    ui.hud.setVisible(false);
  }

  function menu(): void {
    end();
    load(index);
    screen.menu();
  }

  const screen = showCoach(ui.hud.element.parentElement!, {
    i18n,
    strength: () => settings.scolding,
    drive() {
      options.onStart();
      start(0);
    },
    retry: () => start(index),
    next() {
      if (index + 1 < ROUNDS.length) start(index + 1);
      else screen.done();
    },
    menu: () => menu(),
    back: () => void (location.search = ''),
  });

  const late = (mistake: Mistake): void => {
    end();
    const { next, params } = nextTime(run.world, mistake, run.world.sight.vSafe);
    screen.late({
      act: ACT_OF_RULE[mistake.rule],
      job: braked ? 'card.coach.late' : 'card.coach.none',
      reason: mistake.text,
      next,
      params,
      joke: JOKES[lates++ % JOKES.length]!,
    });
  };

  menu();

  return {
    step(): void {
      if (paused || !driving) return;
      const { brake } = input.read(DT);
      const { world } = run;
      braked ||= brake > 0;
      copy(before, world.player, world.actors);
      const drive = sayippuDrives(run, brake);
      run.step(drive);
      reveal.keep(run);
      sound.step(world);
      copy(after, world.player, world.actors);
      view = world.camera.view;
      held = brake > 0 ? held + DT : 0;
      if (values.hint?.key === 'coach.holding') {
        if (!held) values.hint = null;
      } else if (held > HELD) values.hint = { key: 'coach.holding' };
      else if (values.hint && world.time > 6) values.hint = null;
      values.time = world.time;
      values.kmh = world.player.speed * 3.6;
      values.steer = drive.steer;
      ui.hud.update(values);
      const mistake = world.mistakes.find((m) => m.result === 'rewind');
      if (mistake) late(mistake);
      else if (world.phase !== 'driving' || reveal.bendIsOver(run)) {
        end();
        screen.ask(ROUNDS[index]!.reason);
      }
    },
    draw(alpha: number, dt: number): void {
      stage.draw(before, after, paused || !driving ? 1 : alpha, view, run.world, dt);
    },
    on(event: SessionEvent): void {
      if (event.type === 'pause' && driving) {
        paused = true;
        input.release();
        sound.setPaused(true);
        ui.showPause({ title: run.world.level.title, noted: [] });
      } else if (event.type === 'resume') {
        paused = false;
        sound.setPaused(false);
      } else if (event.type === 'restart') {
        paused = false;
        sound.setPaused(false);
        start(index);
      } else if (event.type === 'leave') {
        paused = false;
        menu();
      } else if (event.type === 'view') view = view === 'tilted' ? 'driver' : 'tilted';
    },
    pause(): void {
      this.on({ type: 'pause' });
    },
    get paused(): boolean {
      return paused;
    },
    get run(): Sim {
      return run;
    },
    refresh(): void {
      ui.hud.update(values);
    },
  };
}
