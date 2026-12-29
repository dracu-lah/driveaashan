/**
 * The inputs of a careful driver for every pass of a level, recorded in Node
 * with the drivers of `tests/drive`. The sim is deterministic, so the game in
 * the browser drives the same way when it is fed them. Variant 0 of each pass.
 */
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import type { DriveInput } from '../../../src/sim/types.ts';
import type { Sim } from '../../../src/sim/world.ts';

const root = fileURLToPath(new URL('../../..', import.meta.url));

/** As the drive tests run each level: their scripted drivers steer by themselves. */
export const PATH_HELP: Record<string, 'full' | 'off'> = {
  '1.1': 'off', '1.2': 'full', '1.3': 'off', '1.4': 'full', '1.5': 'off', '1.6': 'full', 'park.1': 'off', 'park.2': 'off', 'park.4': 'off',
  'park.5': 'off', 'park.6': 'off',
};

export type Load = (path: string) => Promise<Record<string, any>>;

/** The drive tests' own drivers, loaded in Node without vitest. */
export async function withDrivers<T>(use: (load: Load) => Promise<T>): Promise<T> {
  const server = await createServer({
    root,
    configFile: false,
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false },
    resolve: { alias: { vitest: fileURLToPath(new URL('./vitest-stub.js', import.meta.url)) } },
  });
  try {
    return await use((path) => server.ssrLoadModule(`/${path}`));
  } finally {
    await server.close();
  }
}

export function record(levelId: string, at = 0, gearbox: 'auto' | 'manual' = 'auto'): Promise<DriveInput[][]> {
  return withDrivers(async (load) => {
    const scene = await load('tests/drive/scene.ts');
    const { careful, play } = await load('tests/drive/drivers.ts');
    const parking = levelId.startsWith('park.');
    const ground = levelId === 'park.5' || levelId === 'park.6' ? await load('tests/drive/drivers/ground.ts') : undefined;
    const drivers = levelId === '1.4' ? undefined : await load(`tests/drive/drivers/${parking ? 'park' : levelId}.ts`);
    const { VEHICLES } = await load('src/sim/vehicle/index.ts');
    const passes: { id: string; variants: { id: string }[] }[] = scene.loadLevel(levelId).level.passes;
    return passes.map(({ id: pass, variants }) => {
      const variant = variants[Math.min(at, variants.length - 1)]!.id;
      const run: Sim = scene.sim({ levelId, pass, variant, gearbox, pathHelp: PATH_HELP[levelId] });
      const inputs: DriveInput[] = [];
      const step = run.step.bind(run);
      run.step = (input) => {
        inputs.push({ ...input });
        step(input);
      };
      if (levelId === '1.6') {
        drivers!.driveLeg(run, drivers!.tripDriver(), VEHICLES.small);
      } else if (ground) {
        (levelId === 'park.5' ? ground.driveH : ground.driveGate)({ ...ground.start(levelId, pass, 'small'), run });
      } else if (parking) {
        const spot = { ...drivers!.start(levelId, pass), run };
        const way = levelId === 'park.1' ? drivers!.backIn : levelId === 'park.2' ? drivers!.driveIn : drivers!.toMark;
        way(spot);
      } else if (levelId === '1.5') {
        const driver = drivers!.yardDriver(run, VEHICLES.small);
        driver.until(() => {
          driver.leave(driver.park());
          driver.exit();
        });
      } else {
        const driver = levelId === '1.1' ? drivers!.careful11(run) :
          levelId === '1.2' ? drivers!.humpWise :
          levelId === '1.3' ? drivers!.careful13(pass, variant) : careful;
        play(run, driver, 150);
      }
      if (run.world.phase !== 'done') throw new Error(`${levelId} ${pass} ${variant} ended ${run.world.phase}`);
      return inputs;
    });
  });
}
