/**
 * Scripted drivers of town.1: 12 km/h along a chosen place across the road. With
 * no path help they turn the wheel themselves; with full help the input moves
 * the line the help holds.
 */
import type { Level } from '../../../src/sim/types.ts';
import { loadLevel } from '../scene.ts';
import { pointOnPath } from '../../../src/sim/path.ts';
import { maxSteer } from '../../../src/sim/vehicle/steering.ts';
import { pedalsAndGears } from '../gears.ts';
import type { Driver } from '../drivers.ts';

/** `t`, metres right of centre, wanted at `u`. */
export type Line = (u: number) => number;
export const keptLeft: Line = () => -1.1;
/** `t` through the turn and `keptLeft` elsewhere. The turn of each pass runs from about 80 to 94 m. */
export const through = (t: number, from = 78, to = 94): Line => (u) => (u > from && u < to ? t : -1.1);

/** How far ahead it aims, metres. */
const LOOK = 3;
/**
 * town.1 as the roads alone: no traffic, lines or hints, and pass B turned the
 * other way through the box, so both turns can be driven.
 */
export function bareTown1(): ReturnType<typeof loadLevel> {
  const { level, roads } = loadLevel('town.1');
  const bare: Level = {
    ...level,
    passes: level.passes.map(({ tracks: _tracks, lines: _lines, ...pass }) => ({
      ...pass,
      beats: [],
      variants: [{ id: 'nothing', weight: 1, actors: [] }],
      ...(pass.id === 'B' && {
        path: [{ piece: 'town-t1-stem' }, { piece: 'town-t1-right' }, { piece: 'town-t1-east' }],
        end: { piece: 'town-t1-east', s: 35 },
      }),
    })),
  };
  return { level: bare, roads };
}

const at = { x: 0, y: 0, z: 0, heading: 0 };

export function turner(line: Line): Driver {
  /** Where the path help's line is now, followed by the input. */
  let held = line(0);
  return (run) => {
    const { player, config, vehicle } = run.world;
    const input = { ...pedalsAndGears(run, 12 / 3.6, false), indicator: run.pass.id === 'A' && run.progress.u > 50 && player.indicator === 'off' ? ('left' as const) : null };
    const u = run.progress.u;
    if (config.pathHelp === 'full') {
      const move = Math.max(-1, Math.min(1, (line(u + LOOK) - held) * 4));
      held += (move * 1.2) / 60;
      return { ...input, steer: move };
    }
    pointOnPath(run.path, u + LOOK, line(u + LOOK), at);
    const alpha = Math.atan2(at.x - player.x, player.z - at.z) - player.heading;
    const delta = Math.atan((2 * vehicle.wheelbase * Math.sin(alpha)) / Math.hypot(at.x - player.x, at.z - player.z));
    const steer = Math.sign(delta) * Math.min(1, Math.abs(delta) / maxSteer(vehicle, player.speed)) ** (2 / 3);
    return { ...input, steer };
  };
}
