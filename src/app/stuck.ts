/** Go is held and nothing moves: what is in the way, to be said and lit. */
import type { Gearbox, PlayerState, TextKey } from '../sim/types.ts';

export function stuck(
  player: Readonly<PlayerState>,
  gearbox: Gearbox,
  throttle: number,
  { airLow = false, bars = false }: { airLow?: boolean; bars?: boolean } = {},
): { line: TextKey; glow: 'handbrake' | 'gear' | 'clutch' | null } | null {
  if (Math.abs(player.speed) > 0.1 || (throttle < 0.2 && !player.stalled)) return null;
  // A dead engine comes before all else: nothing answers until it runs.
  if (player.stalled) return { line: bars ? 'gears.stalled_bars' : 'gears.stalled', glow: 'clutch' };
  // The hand brake of an air vehicle is not the thing to reach for while the tank fills.
  if (airLow) return { line: 'gears.air_wait', glow: null };
  if (player.handbrake) return { line: 'drive.handbrake_on', glow: 'handbrake' };
  const neutral = gearbox === 'manual' ? player.gear === 0 : player.selector === 'N' || player.selector === 'P';
  return neutral ? { line: 'drive.in_neutral', glow: 'gear' } : null;
}
