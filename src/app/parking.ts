/**
 * The parking ground: the last metres into a bay are seen from the driver's
 * seat; standing, the player may get down and walk round the car; reversing into
 * a bay, a helper calls and goes quiet when it is time to stop. Neither touches
 * the sim, so neither costs a star.
 */
import { lanePoint } from '../sim/road/lane.ts';
import { frontReach } from '../sim/vehicle/shape.ts';
import type { Sim } from '../sim/world.ts';
import type { ParkingPanel, HelperState } from '../ui/parking/index.tsx';
import { createParkGuide, type ParkLine } from './parkGuide.ts';

/** Metres the front bumper is still short of the bay's far end. */
const NEAR = 2;
/** The vehicle is turned in once it is within this of the bay's direction, radians. */
const TURNED_IN = 0.45;

export function nearBay({ world, pass }: Sim): boolean {
  const { player, vehicle } = world;
  return world.level.rules.some((rule) => {
    if (!('bay' in rule) || !rule.bay || (rule.passes && !rule.passes.includes(pass.id))) return false;
    const { piece, s, t, angle, length } = rule.bay;
    const road = world.roads[piece];
    if (!road) return false;
    const bay = lanePoint(road, s, t, false, { x: 0, z: 0, heading: 0 });
    const way = bay.heading + (angle * Math.PI) / 180;
    const off = Math.atan2(Math.sin(player.heading - way), Math.cos(player.heading - way));
    const reach = frontReach(vehicle);
    const x = player.x + reach * Math.sin(player.heading) - (bay.x + (length / 2) * Math.sin(way));
    const z = player.z - reach * Math.cos(player.heading) + (length / 2) * Math.cos(way);
    return Math.abs(off) < TURNED_IN && Math.hypot(x, z - bay.z) < NEAR;
  });
}

/** Metres the helper leaves behind the car when he goes quiet. */
const LEAVE = 0.6;
/** He stands behind the bay: no call from further off, or from beside it. */
const HEARD = 8;
const BESIDE = 1.5;
/** m/s under which the car stands. */
const STILL = 0.1;
/** Steps between two calls. */
const CALL = 54;

export function createYard(panel: (walk: () => void) => ParkingPanel, call: () => void) {
  const bay = { x: 0, z: 0, heading: 0 };
  let walking = false;
  let standing = false;
  let beat = 0;
  const guide = createParkGuide();
  let line: ParkLine | null = null;
  const view = panel(() => {
    walking = !walking && standing;
    view.walking(walking);
  });

  /** What he does for a car backing into a bay of this pass. */
  function helper({ world, pass }: Sim): HelperState {
    const { player, vehicle } = world;
    if (player.selector !== 'R') return 'off';
    const sin = Math.sin(player.heading);
    const cos = Math.cos(player.heading);
    const rearX = player.x - vehicle.rearOverhang * sin;
    const rearZ = player.z + vehicle.rearOverhang * cos;
    for (const rule of world.level.rules) {
      if (!('bay' in rule) || !rule.bay || (rule.passes && !rule.passes.includes(pass.id))) continue;
      const { piece, s, t, angle, length } = rule.bay;
      const road = world.roads[piece];
      if (!road) continue;
      lanePoint(road, s, t, false, bay);
      const way = bay.heading + (angle * Math.PI) / 180;
      const x = rearX - bay.x;
      const z = rearZ - bay.z;
      // How far on the bay's far end lies, in the direction the car is backing.
      const along = x * Math.sin(way) - z * Math.cos(way);
      const toward = Math.sign(-sin * Math.sin(way) - cos * Math.cos(way));
      const room = length / 2 - along * toward;
      const inLine = Math.abs(Math.sin(player.heading - way)) < TURNED_IN;
      if (!inLine || room > HEARD || Math.abs(x * Math.cos(way) + z * Math.sin(way)) > BESIDE) continue;
      return room > LEAVE ? 'come' : 'quiet';
    }
    return 'off';
  }

  return {
    /** What to say about the space, if the pass is one that is talked through. */
    get line(): ParkLine | null {
      return line;
    },
    get walking(): boolean {
      return walking;
    },
    /** After every step of the sim. `driving` is false once a card or the results are up. */
    step(sim: Sim, driving: boolean): void {
      standing = driving && Math.abs(sim.world.player.speed) < STILL;
      if (walking && !standing) {
        walking = false;
        view.walking(false);
      }
      view.canWalk(standing);
      const state = driving ? helper(sim) : 'off';
      view.helper(state);
      line = driving ? guide(sim) : null;
      view.turn(line?.turn);
      beat = state === 'come' ? beat + 1 : 0;
      if (beat % CALL === 1) call();
    },
    close: (): void => view.close(),
  };
}

export type Yard = ReturnType<typeof createYard>;
