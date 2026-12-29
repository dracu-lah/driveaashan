/** When a pass is over: at its end station, unless the pass asks for more. */
import { inBay, offBay, placeBay, type PlacedBay } from './bay.ts';
import { pathU, type Path } from './path.ts';
import type { PlacedGround } from './road/grounds.ts';
import type { Pass, PlayerState } from './types.ts';

/** Metres backward that count as having reversed. */
const REVERSED = 2;
/** Heading error at which a ground's place still counts. */
const FACING = (20 * Math.PI) / 180;

interface EndingStep {
  u: number;
  /** `u` of the front bumper. */
  front: number;
  /** Standing long enough to count as stopped. */
  stopped: boolean;
  dt: number;
}

interface Ending {
  /** Places of the pass's ground reached so far. */
  readonly reached: number;
  /** `again` starts over from the last place reached. */
  reset(again?: boolean): void;
  step(at: EndingStep, player: Readonly<PlayerState>): boolean;
}

/** The middle of the vehicle, or all its wheels, in the place and facing its way. */
function atPlace(
  place: PlacedBay,
  whole: boolean,
  { x, z, heading }: Readonly<PlayerState>,
  middle: number,
  tyres: readonly (readonly [number, number])[],
): boolean {
  if (offBay(place, heading) > FACING) return false;
  if (whole) return inBay(place, x, z, heading, tyres);
  const dx = x + middle * Math.sin(heading) - place.x;
  const dz = z - middle * Math.cos(heading) - place.z;
  const sin = Math.sin(place.heading);
  const cos = Math.cos(place.heading);
  return Math.abs(dx * cos + dz * sin) <= place.width / 2 && Math.abs(dx * sin - dz * cos) <= place.length / 2;
}

/** `middle` is how far ahead of the rear axle the middle of the body is. */
export function createEnding(
  pass: Pass,
  path: Path,
  tyres: readonly (readonly [number, number])[],
  ground?: PlacedGround,
  middle = 0,
): Ending {
  const places = ground?.places.map((p) => ({ at: placeBay(path, p.bay), whole: p.whole })) ?? [];
  let reached = 0;
  const endU = pathU(path, pass.end.piece, pass.end.s);
  const box = pass.stopIn && { from: pathU(path, pass.stopIn.piece, pass.stopIn.from), to: pathU(path, pass.stopIn.piece, pass.stopIn.to) };
  const bay = pass.parkIn && placeBay(path, pass.parkIn);
  let backed = 0;
  return {
    get reached() {
      return reached;
    },
    reset(again = false) {
      backed = 0;
      if (!again) reached = 0;
    },
    step({ u, front, stopped, dt }, player) {
      if (player.speed < 0) backed -= player.speed * dt;
      if (places.length) {
        const next = places[reached];
        const last = reached === places.length - 1;
        const held = !last || !pass.endOnHandbrake || player.handbrake;
        if (next && stopped && held && atPlace(next.at, next.whole, player, middle, tyres)) reached++;
        return reached === places.length;
      }
      // A bay is the only end of its pass.
      const held = !pass.endOnHandbrake || player.handbrake;
      if (bay) return stopped && held && inBay(bay, player.x, player.z, player.heading, tyres);
      if (box && stopped && held && front >= box.from && front <= box.to) return true;
      return u >= endU && (!pass.afterReverse || backed >= REVERSED);
    },
  };
}
