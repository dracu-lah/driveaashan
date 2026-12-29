/** `node tests/drive/replay.ts <saved run>`: drives the saved inputs again and says what happened. */
import { readFileSync } from 'node:fs';
import { FIELDS, type Trace } from './trace.ts';
import { input, sim } from './scene.ts';

const { scene, driver, steps } = JSON.parse(readFileSync(process.argv[2], 'utf8')) as Trace;
const run = sim(scene);
const { world } = run;
console.log(driver, scene);
for (const row of steps) {
  if (row === null) {
    run.restart();
    console.log('restart');
    continue;
  }
  run.step(input(Object.fromEntries(FIELDS.map((key, i) => [key, row[i]]))));
  for (const event of world.events) console.log(world.time.toFixed(2), JSON.stringify(event));
}
const { x, z, speed } = world.player;
console.log(`${world.phase} after ${world.time.toFixed(2)} s at x ${x} z ${z}, ${speed} m/s, ${run.progress.u.toFixed(1)} m along`);
