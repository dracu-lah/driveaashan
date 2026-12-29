/**
 * The drives behind "Watch me once": inputs recorded by `tools/demos/record.ts`,
 * with an automatic. `tests/app/demos.test.ts` plays every one.
 */
import { locate, widthsOnPath } from '../sim/path.ts';
import type { DriveInput, PathHelp, VehicleId } from '../sim/types.ts';
import type { Sim } from '../sim/world.ts';

/** Steps in a row, steer, throttle and brake in hundredths, then whatever else is not at rest. */
export type Frame = [steps: number, steer: number, throttle: number, brake: number, rest?: Partial<DriveInput>];
export interface Demo {
  /** The setting it was driven with. */
  pathHelp: PathHelp;
  frames: Frame[];
}
export type Demos = Record<string, Demo>;

const files = import.meta.glob<Demos>('../../content/demos/*.json', { import: 'default' });

export const demoKey = (level: string, pass: string, variant: string, vehicle: VehicleId): string => `${level}/${pass}/${variant}/${vehicle}`;

/** Nothing for a level with no drive recorded. */
export async function loadDemos(level: string): Promise<Demos> {
  return (await files[`../../content/demos/${level}.json`]?.()) ?? {};
}

const REST: DriveInput = {
  steer: 0, throttle: 0, brake: 0, frontBrake: 0, clutch: 0, handbrake: false, gear: null, look: null,
  indicator: null, horn: false, holdSpeed: false, door: null,
};

/** The inputs one step at a time, then null. */
export function replay(frames: Frame[]): () => DriveInput | null {
  let at = 0;
  let done = 0;
  return () => {
    const frame = frames[at];
    if (!frame) return null;
    const [steps, steer, throttle, brake, rest] = frame;
    if (++done >= steps) {
      at++;
      done = 0;
    }
    return { ...REST, ...rest, steer: steer / 100, throttle: throttle / 100, brake: brake / 100 };
  };
}

const at = { u: 0, s: 0, t: 0, pathIndex: 0, roadIndex: -1 };
const widths = { left: 0, right: 0, shoulderLeft: 0, shoulderRight: 0 };

/** A drive that is shown keeps the middle of the vehicle within this of the edge of the road, m. */
const OFF_ROAD = 1.5;

/** True once a vehicle has left its road, on a pass with no practice ground beside or instead of it. */
export function leftTheRoad({ path, pass, world }: Sim): boolean {
  if (pass.yard || pass.ground) return false;
  const { player } = world;
  at.pathIndex = player.pathIndex;
  at.roadIndex = player.roadIndex;
  locate(path, player.x, player.z, at);
  widthsOnPath(path, at.u, widths);
  const past = at.t < 0 ? -at.t - widths.left - widths.shoulderLeft : at.t - widths.right - widths.shoulderRight;
  return past > OFF_ROAD;
}
