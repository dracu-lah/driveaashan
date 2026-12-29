/**
 * Drives any pass with the scripted driver of `tests/drive`, with the settings a
 * player starts with, and keeps the inputs it gave. The sim is deterministic,
 * so the game drives the same way when it is fed them.
 */
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import type { DriveInput, Gearbox, PathHelp, VehicleId } from '../../src/sim/types.ts';
import type { Sim } from '../../src/sim/world.ts';

const root = fileURLToPath(new URL('../..', import.meta.url));

export interface Drive {
  inputs: DriveInput[];
  /** Why it is not fit to be shown, or nothing. */
  fault: string;
}


/** Steer and pedals in hundredths, so that a recording is small and replays exactly. */
function rounded(input: DriveInput): DriveInput {
  const to = (value: number): number => Math.round(value * 100) / 100 || 0;
  return {
    ...input, steer: to(input.steer), throttle: to(input.throttle), brake: to(input.brake),
    frontBrake: to(input.frontBrake), clutch: to(input.clutch),
  };
}

export async function drivers() {
  const server = await createServer({
    root,
    configFile: false,
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, ws: false },
    resolve: { alias: { vitest: fileURLToPath(new URL('../../tests/browser/levels/vitest-stub.js', import.meta.url)) } },
  });
  const load = (path: string) => server.ssrLoadModule(`/${path}`);
  const scene = await load('tests/drive/scene.ts');
  const common = await load('tests/drive/drivers.ts');
  const car = await load('tests/drive/drivers/park.ts');
  const course = await load('tests/drive/drivers/course.ts');
  const ground = await load('tests/drive/drivers/ground.ts');
  const d11 = await load('tests/drive/drivers/1.1.ts');
  const d12 = await load('tests/drive/drivers/1.2.ts');
  const d13 = await load('tests/drive/drivers/1.3.ts');
  const d15 = await load('tests/drive/drivers/1.5.ts');
  const d16 = await load('tests/drive/drivers/1.6.ts');
  const busy = await load('tests/drive/drivers/busy.ts');
  const autopilot = await load('src/app/autopilot.ts');
  const rider = await load('tests/drive/2w/rider.ts');
  const auto = await load('tests/drive/auto/driver.ts');
  const heavy = await load('tests/drive/bus/finish.ts');
  const { pedalsAndGears } = await load('tests/drive/gears.ts');
  const { createJudge } = await load('src/sim/busy.ts');
  const { VEHICLES } = await load('src/sim/vehicle/index.ts');
  const { demoKey, leftTheRoad } = await load('src/app/demos.ts');
  const { pathU } = await load('src/sim/path.ts');
  const { frontReach } = await load('src/sim/vehicle/shape.ts');

  /** The first drive is over when the car stands at the box, short of the end of the road. */
  function toTheBox(run: Sim): void {
    const box = scene.loadLevel('warmup').level.props.find((p: { type: string }) => p.type === 'stopBox');
    const at = pathU(run.path, box.piece, box.s);
    const left = () => at - run.progress.u - frontReach(run.world.vehicle) - 0.3;
    const driver = () => pedalsAndGears(run, Math.min(19, 3.6 * Math.sqrt(2.4 * Math.max(0, left()))) / 3.6, false);
    for (let still = 0; still < 90 && run.world.time < 60; still = left() < 1 && run.world.player.speed < 0.05 ? still + 1 : 0) run.step(driver());
  }

  const HEAVY = /^(bus|lorry)\./;

  /** `seed` picks the person for the busy road. */
  function go(run: Sim, levelId: string, pass: string, variant: string, vehicle: VehicleId, gearbox: Gearbox, seed: number): void {
    const spot = () => ({ ...car.start(levelId, pass, vehicle, gearbox), run });
    switch (levelId) {
      case '1.1': return void common.play(run, d11.careful11(run), 150);
      case '1.2': return void common.play(run, d12.humpWise, 150);
      case '1.3':
      case '1.3-practice': return void common.play(run, d13.careful13(pass, variant), 150);
      case '1.5': {
        const driver = d15.yardDriver(run, VEHICLES[vehicle]);
        return void driver.until(() => {
          driver.leave(driver.park());
          driver.exit();
        });
      }
      case '1.6': return void d16.driveLeg(run, d16.tripDriver(), VEHICLES[vehicle]);
      case 'park.1': return car.backIn(spot());
      case 'park.2': return car.driveIn(spot());
      case 'park.3': return car.onSlope(spot(), { steer: pass === 'C' ? 0.8 : pass === 'D' ? -0.8 : 0 });
      case 'park.4': return car.toMark(spot());
      case 'park.5': return ground.driveH({ ...ground.start(levelId, pass, vehicle), run });
      case 'park.6': return ground.driveGate({ ...ground.start(levelId, pass, vehicle), run });
      case 'park.7': return course.driveParallel({ ...ground.start(levelId, pass, vehicle), run });
      case 'park.8': return course.driveZigzag({ ...ground.start(levelId, pass, vehicle), run });
      // Its star asks for walking pace.
      case '2w.1': return void rider.ride(run, rider.walking);
      case '2w.2':
      case '2w.3': return void rider.ride(run);
      case 'busy': return void common.play(run, busy.careful(seed), 150);
      case 'warmup': return toTheBox(run);
      // The night lesson: high beam on the empty road, dipped before the other car shows.
      case 'town.9': return void common.play(run, (r: Sim) => ({
        ...autopilot.careful(r),
        beam: r.pass.id === 'A' ? (r.progress.u < 120 ? 'high' as const : 'dip' as const) : null,
      }), 150);
      // A junction needs the driver who signals and waits at it.
      // The drivers of the levels' own tests, who look in both mirrors before moving off.
      default: if (levelId.startsWith('auto.')) return void auto.drive(run);
        return void common.play(run, levelId.startsWith('town.') ? autopilot.careful : common.careful, 150);
    }
  }

  return {
    levels: scene.loadLevel,
    demoKey: demoKey as typeof import('../../src/app/demos.ts').demoKey,
    drive(levelId: string, pass: string, variant: string, vehicle: VehicleId, gearbox: Gearbox = 'auto', seed = 0, pathHelp: PathHelp = 'full', hold = 6): Drive {
      let run: Sim = scene.sim({ levelId, pass, variant, vehicle, gearbox, pathHelp });
      const judge = levelId === 'busy' ? createJudge(run) : null;
      const inputs: DriveInput[] = [];
      let fault = '';
      let held: DriveInput | undefined;
      const keep = (of: Sim): void => {
        run = of;
        const step = of.step.bind(of);
        of.step = (input) => {
          const given = rounded(input);
          // A driver's hands and feet move 10 times a second, not 60.
          if (held && inputs.length % hold) {
            const { steer, throttle, brake, frontBrake, clutch } = held;
            Object.assign(given, { steer, throttle, brake, frontBrake, clutch });
          }
          held = given;
          inputs.push(given);
          step(given);
          const poor = judge?.step();
          if (poor) fault ||= poor.text;
          if (of.world.doubleStop.stage !== 'none') fault ||= 'double stop';
          // The sim has no rule for this on every road, and a drive over the fields teaches nothing.
          if (leftTheRoad(of)) fault ||= 'left the road';
        };
      };
      // A bus or lorry driver sets up a run of its own, in the level's vehicle.
      if (HEAVY.test(levelId)) heavy.finish(levelId, pass, variant, keep);
      else {
        keep(run);
        go(run, levelId, pass, variant, vehicle, gearbox, seed);
      }
      // The first drive ends standing in its box, with road still ahead.
      const ended = run.world.phase === (levelId === 'warmup' ? 'driving' : 'done');
      fault ||= run.world.mistakes[0]?.text ?? (ended ? '' : `ended ${run.world.phase}`);
      return { inputs, fault };
    },
    close: () => server.close(),
  };
}
