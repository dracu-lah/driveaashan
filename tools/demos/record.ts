/**
 * Writes `content/demos/`, the drives behind "Watch me once":
 * `node tools/demos/record.ts [level...]`. Run it again after a level or the sim
 * changes; a pass that no driver gets through cleanly has no drive and no button.
 */
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import type { Demos, Frame } from '../../src/app/demos.ts';
import type { DriveInput, VehicleId } from '../../src/sim/types.ts';
import { drivers } from './drivers.ts';

const out = new URL('../../content/demos/', import.meta.url);
/** The clutch and hill practice has a session of its own, with no mistake card. */
const NOT_PLAYED = /^(clutch-|drill)/;
/** The busy road's careful drivers are people who differ; the first clean one is kept. */
const SEEDS = 8;

function frames(inputs: DriveInput[]): Frame[] {
  const list: Frame[] = [];
  let last = '';
  for (const { steer, throttle, brake, ...other } of inputs) {
    // Only what is not at rest.
    const rest = Object.fromEntries(Object.entries(other).filter(([, value]) => value));
    const frame: Frame = [1, Math.round(steer * 100), Math.round(throttle * 100), Math.round(brake * 100)];
    if (Object.keys(rest).length) frame.push(rest);
    const key = JSON.stringify(frame.slice(1));
    if (key === last) list.at(-1)![0]++;
    else list.push(frame);
    last = key;
  }
  return list;
}

/** The vehicles a player can have the level in. */
function vehiclesOf(id: string, own: VehicleId): VehicleId[] {
  if (id.startsWith('2w.')) return ['scooter', 'motorcycle'];
  return /^(auto|bus|lorry)\./.test(id) ? [own] : ['small', 'larger'];
}

const asked = process.argv.slice(2);
const all = readdirSync(new URL('../../content/levels/', import.meta.url)).map((f) => f.replace('.json', ''));
const ids = (asked.length ? asked : all).filter((id) => !NOT_PLAYED.test(id));
const tool = await drivers();
mkdirSync(out, { recursive: true });
for (const id of ids) {
  const { level } = tool.levels(id);
  const cars: VehicleId[] = vehiclesOf(id, level.defaults.vehicle);
  const demos: Demos = {};
  for (const pass of level.passes) {
    for (const variant of pass.variants) {
      for (const vehicle of cars) {
        const key = tool.demoKey(id, pass.id, variant.id, vehicle);
        let fault = '';
        try {
          // With the player's setting if a driver gets through so; a few scripts steer for none.
          // Hands and feet that move 10 times a second, else at every step where a tight line needs it.
          for (const hold of [6, 3, 2, 1]) {
            for (const pathHelp of ['full', 'off'] as const) {
              for (let seed = 0; seed < (id === 'busy' ? SEEDS : 1) && !demos[key]; seed++) {
                const drive = tool.drive(id, pass.id, variant.id, vehicle, 'auto', seed, pathHelp, hold);
                fault = drive.fault;
                if (!fault) demos[key] = { pathHelp, frames: frames(drive.inputs) };
              }
            }
          }
        } catch (error) {
          fault = (error as Error).message;
        }
        if (!demos[key]) console.log(`no drive for ${key}: ${fault}`);
      }
    }
  }
  const file = new URL(`${id}.json`, out);
  if (Object.keys(demos).length) writeFileSync(file, `${JSON.stringify(demos)}\n`);
  else rmSync(file, { force: true });
}
await tool.close();
