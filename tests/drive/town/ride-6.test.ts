/** town.6 in a scooter, a motorcycle and an auto. */
import { careful } from '../../../src/app/autopilot.ts';
import type { Sim } from '../../../src/sim/world.ts';
import { actor, impatient, rides, type Caught } from './ride.ts';

/** Someone on the ring is on the move and close. */
const close = (s: Sim): boolean =>
  s.world.actors.some(({ id }) => {
    const other = actor(s, id);
    return other.speed > 1 && Math.hypot(other.x - s.world.player.x, other.z - s.world.player.z) < 11;
  });
/** Stops at the mouth, then creeps out in front of whoever is coming. */
const creepsOut = () => impatient(87, close, 5);
const into = (name: string, pass: string, variant: string): Caught => [name, pass, variant, creepsOut, 'town.circle_first'];

rides('town.6', [
  into('out in front of a car', 'A', 'car'),
  into('out in front of two-wheelers', 'B', 'two'),
  into('out in front of cars', 'C', 'cars'),
  ['leaving without the left signal', 'A', 'nothing', () => (s) => ({ ...careful(s), indicator: s.world.player.indicator === 'off' ? null : 'off' }), 'town.signal_exit'],
]);
