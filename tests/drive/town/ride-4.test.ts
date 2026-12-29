/** town.4 in a scooter, a motorcycle and an auto. */
import { stopsAt } from '../drivers/town.4.ts';
import { rides, rolling } from './ride.ts';

rides('town.4', [
  ['past someone on the crossing from the left', 'A', 'left', () => rolling(20), 'town.let_cross'],
  ['past someone on the crossing from the right', 'A', 'right', () => rolling(20), 'town.let_cross'],
  ['into the stopped lorry', 'B', 'van', () => rolling(20), 'town.lorry_touched'],
  ['standing on the stripes', 'C', 'queue', () => stopsAt(153), 'town.on_crossing'],
]);
