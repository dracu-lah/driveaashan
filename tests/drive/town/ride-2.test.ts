/** town.2 in a scooter, a motorcycle and an auto. */
import { careful } from '../../../src/app/autopilot.ts';
import { actor, impatient, rides, rolling } from './ride.ts';

rides('town.2', [
  ['turning across the oncoming car', 'A', 'car', () => impatient(83, (s) => actor(s, 'car').x < 17, 12), 'town.made_brake_oncoming'],
  ['turning close behind the bus', 'B', 'bus', () => impatient(83, (s) => actor(s, 'bus').x < -11, 12), 'town.bus_hid'],
  ['no right signal', 'A', 'nothing', () => (s) => ({ ...careful(s), indicator: null }), 'town.signal_turn_right'],
  [
    'not stopping for the person crossing',
    'C',
    'all',
    () => {
      const on = rolling(10);
      return (s) => (actor(s, 'scooter').x > -11 ? careful(s) : on(s));
    },
    'town.walker',
  ],
]);
