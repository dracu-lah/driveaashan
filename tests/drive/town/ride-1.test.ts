/** town.1 in a scooter, a motorcycle and an auto. */
import { careful } from '../../../src/app/autopilot.ts';
import { actor, impatient, rides, rolling } from './ride.ts';

rides('town.1', [
  ['running the stop line', 'B', 'nothing', () => rolling(12), 'town.stop_line'],
  ['out in front of the car from the right', 'A', 'cars', () => impatient(85.8, (s) => actor(s, 'car').x < 16 && actor(s, 'car').x > 6), 'town.made_brake'],
  ['too fast past the mouth', 'A', 'nothing', () => rolling(35), 'town.slow_mouth'],
  ['no left signal', 'C', 'nothing', () => (s) => ({ ...careful(s), indicator: null }), 'town.signal_left'],
], { goStops: false });
