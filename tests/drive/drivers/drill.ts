/**
 * Drivers for the clutch drills. They work the pedals as a thumb would: the
 * clutch comes up at a set rate to where this vehicle bites.
 */
import type { DriveInput, VehicleId } from '../../../src/sim/types.ts';
import { createDrill, type DrillState } from '../../../src/sim/drill.ts';
import { USUAL_BITE } from '../../../src/sim/vehicle/clutch.ts';
import { DT, type Sim } from '../../../src/sim/world.ts';
import { input, loadLevel, sim } from '../scene.ts';

type Habit = 'good' | 'tooFast' | 'tooSlow' | 'noHandbrake' | 'usesHandbrake';

export interface Run {
  sim: Sim;
  state: DrillState;
  /** Every word the instructor said, in order. */
  lines: string[];
}

export function drive(level: string, pass: string, vehicle: VehicleId, habit: Habit = 'good', watch?: (input: DriveInput) => void): Run {
  const run = sim({ levelId: level, pass, variant: 'alone', vehicle, gearbox: 'manual' });
  const drill = loadLevel(level).level.drill!;
  const judge = createDrill(drill, run);
  const { player, vehicle: car } = run.world;
  const bite = car.bite ?? USUAL_BITE;
  /** Pedal position that passes this share of the clutch. */
  const at = (share: number): number => bite.from - Math.sqrt(share) * bite.span;
  const lines: string[] = [];
  const footStart = drill.footOnly?.includes(pass) ?? false;
  const handStart = drill.handbrake?.includes(pass) ?? false;

  let clutch = 1;
  let handbrake = handStart && habit !== 'noHandbrake';
  let stopping = false;
  let lastStop = run.progress.u;
  let t = 0;

  const step = (part: Partial<DriveInput>): void => {
    const now = input({ clutch, handbrake, ...part });
    watch?.({ ...now });
    run.step(now);
    const state = judge.step(now, DT);
    if (state.line && lines.at(-1) !== state.line) lines.push(state.line);
    t += DT;
  };
  const towards = (goal: number, perSecond: number): void => {
    clutch += Math.max(-perSecond * DT, Math.min(perSecond * DT, goal - clutch));
  };

  const hold = footStart && habit !== 'usesHandbrake' ? 0.6 : 0;
  if (footStart && habit === 'usesHandbrake') handbrake = true;
  step({ brake: hold });
  step({ brake: hold, gear: 1 });

  while (t < 90 && !judge.state.done) {
    const speed = Math.abs(player.speed);
    const gone = run.progress.u - lastStop;
    if (drill.goal === 'bite') {
      towards(habit === 'tooFast' ? 0 : at(0.15), habit === 'tooFast' ? 8 : 0.4);
      step({});
      continue;
    }
    if (player.stalled) {
      clutch = 1;
      handbrake = handStart && habit !== 'noHandbrake';
      step({ brake: 0.6 });
      if (habit === 'tooFast') break;
      continue;
    }
    if (habit === 'tooFast') {
      towards(0, 8);
      step({});
      continue;
    }
    // Stops coming up at the bite and drives it on the accelerator.
    if (habit === 'tooSlow' && clutch <= at(0.15) + 0.01) {
      handbrake = false;
      step({ throttle: 0.45 });
      continue;
    }
    if (drill.goal === 'crawl') {
      if (gone > 6) stopping = true;
      if (stopping) {
        clutch = 1;
        step({ brake: 0.5 });
        if (player.speed === 0) {
          step({ brake: 0.5 });
          stopping = false;
          lastStop = run.progress.u;
        }
        continue;
      }
      const ride = speed > 2 ? 1 : at(0.2);
      towards(ride, ride === 1 ? 3 : 0.5);
      if (speed > 1.2) towards(0, 0.6);
      step({ throttle: speed < 1.5 ? 0.2 : 0 });
      continue;
    }
    // Up to the bite, then the brake off and the clutch on up.
    const biting = at(0.2);
    if (clutch > biting + 0.005 && (handbrake || player.brake > 0 || player.speed === 0)) {
      towards(biting, 0.4);
      step({ brake: hold, throttle: handStart && clutch < bite.from ? 0.4 : 0 });
      continue;
    }
    handbrake = false;
    // A good driver listens to the engine: more accelerator, and the clutch waits, when it labours.
    const { idleRpm } = car.engine;
    if (player.rpm > idleRpm * 0.8) towards(0, speed > 1.5 ? 0.5 : 0.12);
    step({ throttle: speed > 4 ? 0.15 : player.rpm < idleRpm * 1.5 ? 0.9 : 0.4 });
  }
  return { sim: run, state: judge.state, lines };
}
