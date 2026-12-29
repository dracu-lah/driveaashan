/** How well a vehicle was parked: room to each line, angle, changes of direction and rolling back. Time is not in it. */
import { offBay, type PlacedBay } from './bay.ts';
import type { Parked, PlayerState, Vehicle } from './types.ts';
import { frontReach } from './vehicle/shape.ts';

/** Road-wheel angle that counts as turned toward or away from a kerb, radians. */
export const WHEELS_TURNED = (15 * Math.PI) / 180;
/** Metres the other way that count as a change of direction. */
const CHANGED = 0.2;

export function createMovement() {
  const state = { rolled: 0, worst: 0, changes: 0 };
  let chosen = 1;
  let going = 0;
  let other = 0;
  return {
    state,
    reset(): void {
      state.rolled = state.worst = state.changes = 0;
      chosen = 1;
      going = other = 0;
    },
    step(player: Readonly<PlayerState>, dt: number): void {
      const way = player.selector === 'R' || player.gear < 0 ? -1 : 1;
      if (way !== chosen) state.rolled = 0;
      chosen = way;
      // Back from the furthest point reached in the chosen direction.
      state.rolled = Math.max(0, state.rolled - way * player.speed * dt);
      state.worst = Math.max(state.worst, state.rolled);
      const moving = Math.sign(player.speed);
      if (!moving) return;
      if (!going) going = moving;
      other = moving === going ? 0 : other + Math.abs(player.speed) * dt;
      if (other > CHANGED) {
        going = moving;
        other = 0;
        state.changes++;
      }
    },
  };
}

/** The body's corners against the lines of the bay; left and right are the driver's. */
export function measure(
  bay: PlacedBay,
  vehicle: Vehicle,
  { x, z, heading }: Readonly<PlayerState>,
  movement: { changes: number; worst: number },
): Parked {
  const sin = Math.sin(heading);
  const cos = Math.cos(heading);
  const baySin = Math.sin(bay.heading);
  const bayCos = Math.cos(bay.heading);
  const half = vehicle.width / 2;
  const across: number[] = [];
  const along: number[] = [];
  for (const right of [-half, half]) {
    for (const ahead of [-vehicle.rearOverhang, frontReach(vehicle)]) {
      const dx = x + right * cos + ahead * sin - bay.x;
      const dz = z + right * sin - ahead * cos - bay.z;
      across.push(dx * bayCos + dz * baySin);
      along.push(dx * baySin - dz * bayCos);
    }
  }
  const turned = Math.cos(heading - bay.heading) < 0;
  const low = bay.width / 2 + Math.min(...across);
  const high = bay.width / 2 - Math.max(...across);
  const top = bay.length / 2 - Math.max(...along);
  const bottom = bay.length / 2 + Math.min(...along);
  return {
    left: turned ? high : low,
    right: turned ? low : high,
    front: turned ? bottom : top,
    back: turned ? top : bottom,
    degrees: (offBay(bay, heading) * 180) / Math.PI,
    changes: movement.changes,
    rolled: movement.worst,
  };
}
