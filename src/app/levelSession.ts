/**
 * One playable level: each pass with one variant drawn, after the stop box on
 * P01 for a first drive. It runs the simulation and tells the picture,
 * the screens and the sound what to show. All its times count steps, so pause
 * holds them.
 *
 * This file is the way in: it hands each step and each tap to `level/`:
 * `state` (what is remembered), `scenes` (putting a pass on the road), `drive`
 * (a step of driving and the pass's end), `events` (hints and lit controls),
 * `hud`, `mistake` (the card and "See it again"), `watch` ("Watch me once"),
 * `stop` (the Double Stop), `passEnd`, `results`, and `types`.
 */
import type { DriveInput } from '../sim/types.ts';
import { DT } from '../sim/world.ts';
import { careful } from './autopilot.ts';
import { drive } from './level/drive.ts';
import { sayHeldBack } from './level/events.ts';
import { opening, WAITS } from './level/guide.ts';
import { push } from './level/hud.ts';
import { onCard, stepCard, stepFreeze } from './level/mistake.ts';
import { carryOn, chooseWay, stepDone } from './level/passEnd.ts';
import { onResults } from './level/results.ts';
import { hold, leave, load } from './level/scenes.ts';
import { createState, rides } from './level/state.ts';
import { onStop, playStop } from './level/stop.ts';
import type { SessionEvent, SessionOptions } from './level/types.ts';
import { loadRecordings, myTurn, watch } from './level/watch.ts';

export * from './level/types.ts';
export type { RewindCard } from './card.ts';
export type { Moment } from './reveal.ts';
export type { Snapshot } from './snapshot.ts';

export function createSession(options: SessionOptions) {
  const s = createState(options);
  const { input, screens, sound, stage } = options;
  const demosLoaded = loadRecordings(s);

  const touched = (drive: DriveInput): boolean =>
    drive.steer !== 0 || drive.throttle > 0 || drive.brake > 0 || drive.frontBrake > 0 || drive.clutch > 0 || drive.horn || drive.handbrake ||
    drive.look !== null || drive.gear !== null || drive.indicator !== null || drive.door !== null || drive.holdSpeed;

  function pause(): void {
    // The card and the results are pauses themselves, and the Double Stop must not be covered.
    if (s.paused || s.phase === 'card' || s.phase === 'stop' || s.phase === 'results') return;
    s.paused = true;
    input.release();
    sound?.setPaused(true);
    screens.showPause({ title: s.run.world.level.title, noted: s.noted });
  }

  function unpause(): void {
    s.paused = false;
    sound?.setPaused(false);
  }

  function step(): void {
    if (s.paused) return;
    s.ticks++;
    const { phase } = s;
    options.yard?.step(s.run, phase === 'ready' || phase === 'driving');
    if (phase === 'ready') {
      const controls = input.read(DT);
      const first = opening(s.run.pass.beats[0]);
      if (touched(controls)) s.values.hint = null;
      // Told to wait, the learner waits, and the road goes on: the line stays until the car moves.
      else if (first && WAITS.has(first)) s.stays = first;
      else return;
      s.phase = 'driving';
      drive(s, controls);
    } else if (phase === 'driving') {
      drive(s, input.read(DT));
    } else if (phase === 'watching') {
      input.read(DT);
      const next = s.shown!.next();
      if (next) drive(s, next);
      else myTurn(s);
    } else if (phase === 'stop') {
      playStop(s, input.read(DT));
    } else if (phase === 'ending') {
      // The instructor's foot, not the player's.
      input.read(DT);
      drive(s, { ...careful(s.run, true), horn: false, throttle: 0, brake: 0.5 });
    } else if (phase === 'freeze') {
      input.read(DT);
      stepFreeze(s);
    } else if (phase === 'card') {
      input.read(DT);
      stepCard(s);
    } else {
      input.read(DT);
      stepDone(s);
    }
    push(s);
  }

  if (options.resume) {
    load(s, options.scenes.findIndex((scene) => scene.pass === options.resume));
    s.phase = 'done';
    s.values.offer = 'carryOn';
    s.values.hint = null;
    s.values.ready = false;
    chooseWay(s);
  } else load(s, 0);

  return {
    step,
    demosLoaded,
    watch: (): void => watch(s),
    draw(alpha: number, dt: number): void {
      const moment = s.view === 'reveal' && s.phase === 'done' ? s.reveal.moment : undefined;
      stage.draw(s.before, s.after, s.paused ? 1 : alpha, options.yard?.walking ? 'walk' : s.view, s.run.world, dt, moment, s.again?.seat, s.again ? s.frame : undefined);
    },
    on(event: SessionEvent): void {
      switch (event.type) {
        case 'pause':
          pause();
          break;
        case 'resume':
          unpause();
          break;
        case 'restart':
          unpause();
          s.run.restart();
          hold(s);
          break;
        case 'leave':
          unpause();
          leave(s);
          break;
        case 'view':
          if (s.phase !== 'done' && !s.run.world.camera.locked) s.view = s.chosenView = s.view === 'tilted' ? 'driver' : 'tilted';
          break;
        case 'offer':
          if (s.phase === 'watching') myTurn(s);
          else if (s.phase === 'done') carryOn(s);
          else sayHeldBack(s);
          break;
        case 'stop':
          onStop(s, event.action);
          break;
        case 'results':
          if (s.phase === 'results') onResults(s, event.action);
          break;
        case 'rewind':
          if (s.phase === 'card') onCard(s, event.action);
      }
      push(s);
    },
    pause,
    /** Puts the waiting scene's first hint and numbers on a fresh HUD. */
    refresh(): void {
      push(s);
    },
    get phase() {
      return s.phase;
    },
    get paused() {
      return s.paused;
    },
    get sceneIndex() {
      return s.index;
    },
    get view() {
      return s.view;
    },
    get run() {
      return s.run;
    },
    hud: s.values,
    /** A two-wheeler's brakes, throttle, foot and last look; absent in a car. */
    get ride() {
      return options.ride || rides(s) ? s.limbs : undefined;
    },
  };
}

export type Session = ReturnType<typeof createSession>;
