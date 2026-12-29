/** town.7 in a scooter, a motorcycle and an auto. */
import { careful } from '../../../src/app/autopilot.ts';
import { heedless, onwardFrom } from './lights.ts';
import { rides } from './ride.ts';

rides('town.7', [
  ['at the closing gate', 'A', 'train', () => heedless, 'town.ran_gate'],
  ['at the closing gate again', 'C', 'train', () => heedless, 'town.ran_gate'],
  ['no look at the open crossing', 'A', 'nothing', () => onwardFrom(180), 'town.no_gate'],
  ['onto the rails behind the queue', 'B', 'train', () => onwardFrom(100), 'town.on_rails'],
  ['round the queue at the gate', 'B', 'train', () => (s) => (s.progress.u < 132 ? careful(s) : { ...heedless(s), steer: s.world.player.t < 1.4 ? 0.6 : 0 }), 'town.pass_at_rails'],
], { goStops: false });
