/** town.5 in a scooter, a motorcycle and an auto. */
import { careful } from '../../../src/app/autopilot.ts';
import { heedless, onwardFrom } from './lights.ts';
import { input } from '../scene.ts';
import { rides } from './ride.ts';

rides('town.5', [
  ['driving on at red', 'A', 'nothing', () => heedless, 'town.ran_red'],
  ['driving on at amber', 'B', 'busy', () => heedless, 'town.ran_amber'],
  ['going the moment it turns green', 'A', 'busy', () => (s) => (s.world.lamps[0]!.state === 'green' && s.progress.u < 100 ? (s.world.vehicle.family === 'twoWheeler' && s.world.config.gearbox === 'auto' ? heedless(s) : input({ throttle: 1 })) : careful(s)), 'town.still_inside'],
  ['right without a signal', 'B', 'busy', () => (s) => ({ ...careful(s), indicator: null }), 'town.signal_lights_right'],
  ['following a queue into the junction', 'C', 'busy', () => onwardFrom(190), 'town.road_full'],
]);
