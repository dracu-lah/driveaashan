/** town.3 in a scooter, a motorcycle and an auto. */
import { rides, rolling } from './ride.ts';

rides('town.3', [
  ['straight through, traffic from the right', 'A', 'right', () => rolling(14), 'town.from_right'],
  ['straight through, cars at both', 'B', 'cars', () => rolling(14), 'town.did_not_wait'],
  ['straight through, the hidden one', 'C', 'hidden', () => rolling(14), 'town.from_right'],
  ['a crossing at 20 km/h', 'A', 'nothing', () => rolling(21), 'town.no_signs_slow'],
]);
