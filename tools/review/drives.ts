/** The recorded drives the pictures are taken from. The simulation is the same in Node and in the page. */
import type { DriveInput, PathHelp, VehicleId } from '../../src/sim/types.ts';
import type { Sim } from '../../src/sim/world.ts';
import { record as played } from '../../tests/browser/levels/played.ts';
import { record, withDrivers } from '../../tests/browser/levels/record.ts';

export const CAR_LEVELS = ['1.1', '1.2', '1.3', '1.4', '1.5', '1.6'];
export const PARKING = ['park.1', 'park.2', 'park.3', 'park.4', 'park.5', 'park.6'];
export const RIDES: Record<string, VehicleId> = { '2w.1': 'scooter', '2w.2': 'motorcycle', '2w.3': 'scooter' };
const count = (name: string, n: number): string[] => Array.from({ length: n }, (_, i) => `${name}.${i + 1}`);
/** The town levels in the small car. town.10 is left out: its direction boards choose the next pass. */
export const TOWN = count('town', 9);
/** The auto-rickshaw, bus and lorry levels. */
export const HEAVY = [...count('auto', 7), ...count('bus', 8), ...count('lorry', 8)];
const EARLY = ['bus.2', 'lorry.4'];
export const BUSY = ['walkers', 'fastBus', 'lorry', 'squeeze', 'wrongSide', 'autoStop', 'busPullOut', 'dog', 'cow', 'gate', 'children'];
export const DRILLS: [level: string, passes: string[]][] = [
  ['clutch-1', ['A']], ['clutch-2', ['A']], ['clutch-3', ['A']], ['clutch-4', ['A']], ['clutch-5', ['A', 'B']],
];

export interface Drives {
  /** By level id, `busy/<scene>` or `<drill>/<pass>`: the inputs of each pass. */
  [id: string]: DriveInput[][];
}

/** Keeps every input a run is stepped with. */
function listen(run: Sim): DriveInput[] {
  const inputs: DriveInput[] = [];
  const step = run.step.bind(run);
  run.step = (input) => {
    inputs.push({ ...input });
    step(input);
  };
  return inputs;
}

/** The steering help each part of a town level was recorded with. */
export const TOWN_HELP: Record<string, PathHelp[]> = {};

export async function recordAll(ids: string[]): Promise<Drives> {
  const drives: Drives = {};
  for (const id of ids.filter((level) => CAR_LEVELS.includes(level) || (PARKING.includes(level) && level !== 'park.3'))) drives[id] = await record(id);
  for (const id of TOWN.filter((level) => ids.includes(level))) {
    const passes = await played(id, 0);
    drives[id] = passes.map((pass) => pass.inputs);
    TOWN_HELP[id] = passes.map((pass) => pass.pathHelp);
  }
  await withDrivers(async (load) => {
    const { loadLevel, sim } = await load('tests/drive/scene.ts');
    if (ids.includes('park.3')) {
      const park = await load('tests/drive/drivers/park.ts');
      // Up the hill the front wheels turn away from the edge, down the hill towards it.
      const steer: Record<string, number> = { C: 0.8, D: -0.8 };
      drives['park.3'] = loadLevel('park.3').level.passes.map(({ id: pass }: { id: string }) => {
        const spot = park.start('park.3', pass);
        const inputs = listen(spot.run);
        park.onSlope(spot, { steer: steer[pass] ?? 0 });
        return inputs;
      });
    }
    for (const id of HEAVY.filter((level) => ids.includes(level))) {
      const auto = id.startsWith('auto.') ? await load('tests/drive/auto/driver.ts') : undefined;
      const heavy = auto ? undefined : await load('tests/drive/bus/finish.ts');
      drives[id] = loadLevel(id).level.passes.map(({ id: pass, variants }: { id: string; variants: { id: string }[] }) => {
        let inputs: DriveInput[] = [];
        const began = (run: Sim): void => void (inputs = listen(run));
        let run: Sim;
        if (auto) {
          run = auto.start(id, pass, variants[0]!.id) as Sim;
          began(run);
          auto.drive(run);
        } else run = heavy!.finish(id, pass, variants[0]!.id, began);
        if (run.world.phase !== 'done') throw new Error(`${id} ${pass} ended ${run.world.phase}`);
        return inputs;
      });
    }
    // Flat out gets no card from these two: their mistake is the turn taken early, in the first part.
    for (const id of EARLY.filter((level) => ids.includes(level))) {
      const { carefully, drive, passes, start, turningEarly } = await load('tests/drive/bus/driver.ts');
      const run = start(id, passes(id)[0].pass) as Sim;
      const inputs = listen(run);
      drive(run, turningEarly(carefully()));
      if (run.world.phase !== 'rewind') throw new Error(`${id} turned early ended ${run.world.phase}`);
      drives[`early/${id}`] = [inputs];
    }
    for (const [id, vehicle] of Object.entries(RIDES)) {
      if (!ids.includes(id)) continue;
      const rider = await load('tests/drive/2w/rider.ts');
      drives[id] = loadLevel(id).level.passes.map(({ id: pass }: { id: string }) => {
        const run = rider.start(id, pass, vehicle);
        const inputs = listen(run);
        rider.ride(run);
        return inputs;
      });
    }
    if (ids.includes('busy')) {
      const { careful } = await load('tests/drive/drivers/busy.ts');
      const { play } = await load('tests/drive/drivers.ts');
      for (const pass of BUSY) {
        const { variants } = loadLevel('busy').level.passes.find((p: { id: string }) => p.id === pass);
        const run = sim({ levelId: 'busy', pass, variant: variants[0].id });
        const inputs = listen(run);
        play(run, careful(1), 120);
        drives[`busy/${pass}`] = [inputs];
      }
    }
    if (ids.includes('drills')) {
      const { drive } = await load('tests/drive/drivers/drill.ts');
      for (const [level, passes] of DRILLS) {
        drives[level] = passes.map((pass) => {
          const inputs: DriveInput[] = [];
          drive(level, pass, 'small', 'good', (input: DriveInput) => inputs.push(input));
          return inputs;
        });
      }
    }
  });
  return drives;
}
