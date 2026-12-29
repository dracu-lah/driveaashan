/** town.9 in a scooter, a motorcycle and an auto. */
import { careful, pedals } from '../../../src/app/autopilot.ts';
import { rides } from './ride.ts';

rides('town.9', [
  ['high beam at the oncoming car', 'A', 'car', () => (s) => ({ ...careful(s), beam: 'high' }), 'town.blinded'],
  ['into the glare as before', 'B', 'glare', () => (s) => ({ ...careful(s), throttle: 0, brake: 0, ...pedals(s.world.player.speed, 30 / 3.6) }), 'town.night_walker'],
  ['faster than the lights reach', 'C', 'dark', () => (s) => ({ ...careful(s), brake: 0, ...pedals(s.world.player.speed, 38 / 3.6) }), 'town.past_lights'],
]);
