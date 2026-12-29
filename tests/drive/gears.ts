/**
 * Turns a wanted speed into input for the scene's gearbox. With a manual it
 * works the clutch from what the car shows, so a driver needs no memory.
 */
import type { DriveInput } from '../../src/sim/types.ts';
import { DT, type Sim } from '../../src/sim/world.ts';
import { input } from './scene.ts';

/** Above this speed, m/s, second gear; below `STOPPING` the clutch goes down to stop. */
const SECOND = 4.5;
const STOPPING = 2;
/** Where the clutch starts to take, and how fast the pedal comes up from there, per second. */
const BITE = 0.8;
const LIFT = 0.5;

/** Pedals that bring the car to `speed` m/s. */
export function pedals(now: number, speed: number): Partial<DriveInput> {
  if (speed <= 0) return { brake: 0.6 };
  // Enough brake to hold the speed down the 6 percent slope.
  if (now > speed - 0.1) return { brake: Math.max(0, Math.min(1, (now - speed) + 0.08)) };
  return { throttle: Math.min(1, speed - now) };
}

export function pedalsAndGears({ world }: Sim, speed: number, horn: boolean): DriveInput {
  const { player, config } = world;
  const feet = pedals(player.speed, speed);
  if (config.gearbox === 'auto') return input({ ...feet, horn, gear: player.selector === 'D' ? null : 'D' });

  const gear = player.speed > SECOND ? 2 : 1;
  const change = player.gear === gear ? null : gear;
  if (config.gearbox === 'choose') return input({ ...feet, horn, gear: change });

  const stopping = speed <= 0 && player.speed < STOPPING;
  if (player.stalled || stopping || change !== null) return input({ ...feet, horn, clutch: 1, gear: change });
  const clutch = Math.max(0, Math.min(BITE, player.clutch) - LIFT * DT);
  // Moving off uphill needs some accelerator while the clutch takes up.
  const gas = feet.throttle ?? 0;
  const throttle = clutch > 0 && speed > 0 ? Math.max(0.35, gas) : gas;
  return input({ ...feet, throttle, horn, clutch });
}

/** Where `withGears` changes up, m/s: early, so that no change comes right at a street speed. */
const SHIFT = [3.5, 7, 9.5];

/** A driver that only works two pedals, given the clutch and gears of a manual. */
export function withGears({ world }: Sim, drive: DriveInput): DriveInput {
  const { player, config } = world;
  if (config.gearbox !== 'manual') return drive;
  // Up past each speed, down only well below it, so that a change does not undo itself.
  const at = Math.max(1, player.gear);
  const up = SHIFT[at - 1];
  const gear = up !== undefined && player.speed > up ? at + 1 : at > 1 && player.speed < SHIFT[at - 2]! - 1.5 ? at - 1 : at;
  const change = player.gear === gear ? null : gear;
  const stopping = drive.brake > 0 && player.speed < STOPPING;
  if (player.stalled || stopping || change !== null) return { ...drive, throttle: 0, clutch: 1, gear: change };
  const clutch = Math.max(0, Math.min(BITE, player.clutch) - LIFT * DT);
  // Some gas to move off; none while the clutch takes up a new gear on the move, which would surge.
  const moving = player.speed >= STOPPING;
  const throttle = clutch > 0 && drive.brake === 0 ? (moving ? 0 : Math.max(0.35, drive.throttle)) : drive.throttle;
  return { ...drive, throttle, clutch };
}
