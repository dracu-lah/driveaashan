/** The two-wheeler of a drive, seen from outside and from the rider's seat. */
import type { LookTarget, PlayerState } from '../../sim/types.ts';
import type { RideState } from './controlsView.ts';
import { makeRiderView } from './riderView.ts';
import { makeRiddenTwoWheeler, type TwoWheelerId } from '../traffic/twoWheelers.ts';

/** What the picture needs beyond the player's state. */
export interface RideLook extends RideState {
  look: LookTarget | null;
  reducedMotion: boolean;
}

/** Before the drive has said anything. */
const REST: RideLook = { front: 0, rear: 0, throttle: 0, footDown: false, look: null, reducedMotion: false };

export function createPlayerBike(id: TwoWheelerId) {
  const outside = makeRiddenTwoWheeler(id);
  const inside = makeRiderView(id);
  return {
    car: outside.model,
    cabin: inside.cabin,
    update(player: PlayerState, ride = REST): void {
      outside.update(player, ride.look);
      const clutch = Math.max(player.clutch, player.shift.clutch);
      inside.update(player, { front: ride.front, rear: ride.rear, throttle: ride.throttle, clutch }, ride.reducedMotion);
    },
  };
}
