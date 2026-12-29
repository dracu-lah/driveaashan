/** Drivers for level 1.2: the humps, and one for each mistake. */
import { pointOnPath } from '../../../src/sim/path.ts';
import { pieceLength } from '../../../src/sim/road/lane.ts';
import type { DriveInput, Level, SceneConfig, SimEvent } from '../../../src/sim/types.ts';
import type { Sim } from '../../../src/sim/world.ts';
import { play, type Driver } from '../drivers.ts';
import { pedalsAndGears } from '../gears.ts';
import { loadLevel, sim } from '../scene.ts';

/** Metres from the rear axle to the nearest hump still ahead or under the front wheels. */
export function toHump({ world, path }: Sim): number {
  const { player, vehicle } = world;
  const { road, rev } = path.pieces[player.pathIndex];
  let least = Infinity;
  for (const hump of road.humps ?? []) {
    const near = rev ? pieceLength(road) - hump.s - hump.length : hump.s;
    const gap = near - player.s - vehicle.wheelbase;
    if (gap > -hump.length - 1) least = Math.min(least, gap);
  }
  return least;
}

/** 20 km/h, down to 12 for a hump, off the pedals on it, and the inside mirror watched. */
export function humpWise(run: Sim): DriveInput {
  const gap = toHump(run);
  const out = pedalsAndGears(run, (gap < 20 ? 12 : 20) / 3.6, false);
  const looked = run.world.looks.last.insideMirror;
  if (looked === undefined || run.world.time - looked > 4) out.look = 'insideMirror';
  if (gap < 0.3) out.brake = 0;
  return out;
}

/** Holds `kmh`, and brakes while the front wheels are on a hump. */
export function brakesOnHump(run: Sim): DriveInput {
  const out = pedalsAndGears(run, 15 / 3.6, false);
  const gap = toHump(run);
  if (gap <= 0 && gap > -3.6) return { ...out, throttle: 0, brake: 0.5 };
  return out;
}

/** Slow, then speeds up once past station `from`. */
export function speedsUp(from: number, kmh = 40): Driver {
  return (run) => pedalsAndGears(run, (run.world.player.s < from ? 20 : kmh) / 3.6, false);
}

/** Hangs about 4 m behind the auto. */
export function tailgates(run: Sim): DriveInput {
  const [auto] = run.world.actors;
  const gap = auto.s - 0.5 - (run.world.player.s + 3);
  return pedalsAndGears(run, (gap > 4 ? 30 : 15) / 3.6, false);
}

/** Steers for lane position `t(run)`. Use with path help off. */
export function steersFor(t: (run: Sim) => number, kmh: number): Driver {
  const at = { x: 0, y: 0, z: 0, heading: 0 };
  return (run) => {
    const { player } = run.world;
    pointOnPath(run.path, run.progress.u + 5, t(run), at);
    const alpha = Math.atan2(at.x - player.x, player.z - at.z) - player.heading;
    const steer = Math.max(-1, Math.min(1, 3 * Math.atan2(Math.sin(alpha), Math.cos(alpha))));
    return { ...pedalsAndGears(run, kmh / 3.6, false), steer };
  };
}

/** Leaves the road on the left to pass the end of each hump. */
export const roundsHumps = steersFor((run) => (toHump(run) < 9 ? -3.2 : -1.4), 10);

export const { level } = loadLevel('1.2');
export const variantsOf = (pass: string) => level.passes.find((p) => p.id === pass)!.variants.map((v) => v.id);

interface Driven {
  run: Sim;
  /** Each event with the station it happened at. */
  events: (SimEvent & { piece: string; s: number })[];
}

export function drive(pass: string, driver: Driver, part: Partial<SceneConfig> = {}, from?: Level): Driven {
  const run = sim({ levelId: '1.2', pass, variant: variantsOf(pass)[0], ...part }, from);
  const events: Driven['events'] = [];
  play(run, driver, 150, ({ world }) => {
    for (const e of world.events) events.push({ ...e, piece: world.player.piece, s: world.player.s });
  });
  return { run, events };
}

export const texts = ({ run }: Driven): string[] => run.world.mistakes.map((m) => m.text);
