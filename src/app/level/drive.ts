/** One step of the car on the road, and whether that ends the pass. */
import type { DriveInput } from '../../sim/types.ts';
import { DT } from '../../sim/world.ts';
import { frontReach } from '../../sim/vehicle/shape.ts';
import { leftTheRoad } from '../demos.ts';
import { nearBay } from '../parking.ts';
import { copy } from '../snapshot.ts';
import { BOX_MARGIN, boxOf, coachBox } from './box.ts';
import { events, looked, tellStuck } from './events.ts';
import { heldForLook, keepLine, rollBack } from './guide.ts';
import { aside, hint, read } from './hud.ts';
import { freeze, mistook } from './mistake.ts';
import { boarded, finish } from './passEnd.ts';
import { isWarmup, type State } from './state.ts';
import { awayFromBay } from './steps.ts';
import { myTurn } from './watch.ts';

/** Seconds stopped in the box that end the first drive. */
const BOX_STOPPED = 0.8;
/** The first drive levels off here, so the box can be stopped in. */
const WARMUP_LIMIT = 20 / 3.6;
/** Metres before path help lets go that the driver is told. */
const HELP_WARNING = 20;
/** The longest the car takes to be eased to a stop for the reveal. */
const EASE_SECONDS = 3;

export function drive(s: State, controls: DriveInput): void {
  const { options, values, run, before, after } = s;
  const { recorder, screens, sound } = options;
  const { world, progress } = run;
  const wasView = world.camera.view;
  if (!s.tableAsked) {
    s.tableAsked = true;
    import('../chayaTable.ts').then((loaded) => (s.table = loaded), () => (s.tableAsked = false));
  }
  copy(before, world.player, world.actors);
  // A step that starts with a look holds the car until the look is made.
  if (s.phase !== 'watching' && heldForLook(s)) {
    controls.throttle = 0;
    // A clutch let up would creep away with a car that has gears.
    if (world.config.gearbox === 'manual') controls.clutch = 1;
  }
  if (isWarmup(s) && world.player.speed > WARMUP_LIMIT) {
    controls.throttle = 0;
    if (!s.toldLimit) hint(s, 'drive.held_slow');
    s.toldLimit = true;
  }
  // Told before the help goes, at every attempt.
  const helpGoes = (run.helpGoesIn() ?? Infinity) < HELP_WARNING;
  if (helpGoes && !s.toldHelp) {
    hint(s, 'drive.own_steer');
    s.steerAsked = s.phase !== 'watching' && world.vehicle.family === 'threeWheeler';
  }
  s.toldHelp = helpGoes;
  run.step(controls);
  const judged = options.coach?.step();
  recorder.push(world, controls);
  copy(after, world.player, world.actors);
  const heard = sound?.step(world);
  aside(s, options.company?.react(heard || undefined));
  screens.hud.look(controls.look);
  if (world.camera.view !== wasView) s.chosenView = null;
  s.view = s.chosenView ?? (world.camera.view === 'tilted' && nearBay(run) ? 'driver' : world.camera.view);
  if (world.time >= s.hintUntil) values.hint = null;
  if (world.time >= s.glowUntil) {
    values.glow = null;
    s.cycle = [];
  }
  if (world.time >= s.asideUntil) values.aside = undefined;
  // A second mistake in the same scene brings one hint back.
  const toBend = progress.lineU - progress.u;
  if (s.rewinds >= 2 && !run.pass.prompted && !values.hint && toBend < 60 && toBend > 40) hint(s, 'bend.slow_on_straight');
  events(s);
  // Backing into a space is talked through, under anything else there is to say.
  const way = s.options.yard?.line;
  if (way && !values.hint) hint(s, way.key, 2 * DT);
  // After the step's own lights, so a tap made this very step puts its button out.
  looked(s, controls.look);
  coachBox(s);
  tellStuck(s, controls);
  keepLine(s);
  // A rider told to steer is told until the bars are touched.
  if (s.steerAsked && controls.steer !== 0) {
    s.steerAsked = false;
    values.hint = null;
    values.glow = null;
  } else if (s.steerAsked) {
    values.hint = { key: 'drive.own_steer' };
    values.glow = 'steer';
    s.glowUntil = world.time;
  }
  const rolling = s.phase === 'driving' ? rollBack(s, DT) : null;
  if (rolling === 'warn') {
    hint(s, 'gears.rolling_back');
    values.glow = 'brake';
    s.glowUntil = world.time + 2 * DT;
  } else if (rolling === 'rewind') mistook(s, { rule: 'rolledBack', result: 'rewind', text: 'gears.rolled_back', beganAt: world.time - 2 });
  const away = awayFromBay(s);
  if (away === 'warn') hint(s, 'drive.bay_behind');
  else if (away === 'rewind') mistook(s, { rule: 'stopTooFar', result: 'rewind', text: 'drive.left_bay', beganAt: world.time - 2 });
  if (judged) mistook(s, judged);
  s.reveal.keep(run);
  read(s, controls);
  if (s.stopScene) return;

  if (s.phase === 'watching') {
    values.offer = 'carryOn';
    // The shown run ends at its end pose, or if it ever slips: the player's turn either way.
    if (world.phase !== 'driving' || leftTheRoad(run)) myTurn(s);
    return;
  }
  if ((world.phase === 'rewind' || judged?.result === 'rewind' || rolling === 'rewind' || away === 'rewind') && s.phase !== 'ending') return freeze(s);
  if (isWarmup(s)) {
    const box = boxOf(s)!;
    const front = progress.u + frontReach(world.vehicle);
    s.stopped = front >= box.from - BOX_MARGIN && Math.abs(world.player.speed) < 0.5 / 3.6 ? s.stopped + DT : 0;
    if (s.stopped >= BOX_STOPPED) {
      const praise = world.player.stalled ? 'drive.stalled_stop' : 'drive.nice_stop';
      return finish(s, front > box.to + BOX_MARGIN ? 'drive.bit_far' : praise);
    }
  }
  const { level } = options.scenes[s.index]!;
  const last = !isWarmup(s) && (boarded(s) ? !run.pass.next : run.pass === level.passes.at(-1));
  // The level's limit is on the results; its last line names a thing done well.
  // A quiet horn is praised only where the horn was the lesson.
  const horn = level.passes.some((p) => p.beats.some((b) => b.do.some((a) => 'glow' in a && a.glow === 'horn')));
  const well = last ? level.stars?.careful.find((c, i) => world.habits[i] && (horn || c.type !== 'noHornOveruse')) : undefined;
  // Down a hill, braking gently is the work of the low gear.
  const onHill = well?.type === 'noHarshBraking' && level.roads.includes('heavy-hill');
  const then = s.noted[0] ?? (last ? level.praise : undefined) ?? (well ? (onHill ? 'well.hill' : `well.${well.type}` as const) : null);
  if (s.phase === 'ending') {
    s.timer += DT;
    if (s.timer >= EASE_SECONDS || Math.abs(world.player.speed) < 0.5 / 3.6 || world.phase !== 'driving') finish(s, then);
  } else if (world.phase === 'done') {
    s.habits = [...world.habits];
    finish(s, then);
  } else if (s.reveal.bendIsOver(run)) {
    s.habits = [...world.habits];
    s.phase = 'ending';
    s.timer = 0;
    values.glow = null;
    // The instructor's foot has no clutch to work.
    world.config.gearbox = 'auto';
    hint(s, null);
  }
}
