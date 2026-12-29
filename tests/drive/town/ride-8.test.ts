/** town.8 in a scooter, a motorcycle and an auto. */
import { overtaker } from '../drivers/town.8.ts';
import { rides } from './ride.ts';

const LOOKS = ['rightMirror', 'rightShoulder'] as const;

rides('town.8', [
  ['passing on the solid line', 'A', 'cart', () => overtaker(47, 12, [...LOOKS]), 'town.solid_pass'],
  ['passing at the bend', 'A', 'cart', () => overtaker(75, 25, [...LOOKS]), 'town.bend_pass'],
  ['passing at the crossing', 'A', 'cart', () => overtaker(121, 25, [...LOOKS]), 'town.zebra_pass8'],
  ['pulling out with no mirror look', 'B', 'clear', () => overtaker(188), 'town.pull_mirror'],
  ['pulling out with no look over the shoulder', 'B', 'clear', () => overtaker(188), 'town.pull_shoulder'],
  ['pulling out into the car coming', 'B', 'oncoming', () => overtaker(200, 15, [...LOOKS]), 'town.cannot_see'],
], { goStops: false });
