/**
 * The fingerprint of how every level drives today, so that engine work on one
 * level cannot change another without anyone noticing. Each scene is driven by a
 * pilot of its own and by the recorded drives, and every step is hashed: place,
 * speed, road users and events. One file a level in `golden/`.
 *
 * After a change that is meant, renew only the levels it changes and say why:
 *
 *   GOLDEN=busy,1.6 tools/lane.sh npx vitest run tests/drive/golden
 *
 * `GOLDEN=all` renews everything, the friends' cards too (`GOLDEN=cards` those).
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { loadDemos, replay, type Demo } from '../../src/app/demos.ts';
import { cardFingerprint } from '../../src/friends/fingerprint.ts';
import { CARD_IDS, CARDS } from '../../src/friends/cards.ts';
import type { DriveInput, LookTarget, SceneConfig } from '../../src/sim/types.ts';
import { VEHICLES } from '../../src/sim/vehicle/index.ts';
import { DT, type Sim } from '../../src/sim/world.ts';
import { input, loadLevel, sim } from './scene.ts';

const dir = new URL('golden/', import.meta.url);
const renew = (process.env.GOLDEN ?? '').split(',');

/** The town chapter is still being built, so it is not held still. */
const LEVELS = readdirSync(new URL('../../content/levels/', import.meta.url))
  .map((file) => file.replace('.json', ''))
  .filter((id) => !id.startsWith('town.'))
  .sort();

const SECONDS = 90;
const REWINDS = 3;

/** Holds about 20 km/h and looks round, whatever happens. It must never change: the files depend on it. */
function pilot(run: Sim): () => DriveInput {
  const looks: LookTarget[] = run.world.vehicle.looks;
  let step = 0;
  return () => {
    const { player, sight } = run.world;
    const speed = Math.max(2, Math.min(20 / 3.6, sight.vSafe));
    // A stop now and then, so that standing rules and waiting road users are met.
    const wanted = step % 1500 > 1200 ? 0 : speed;
    const look = step % 120 === 0 ? looks[(step / 120) % looks.length] : null;
    step++;
    return input({
      gear: player.selector === 'D' ? null : 'D',
      throttle: Math.max(0, Math.min(1, wanted - player.speed)),
      brake: Math.max(0, Math.min(1, player.speed - wanted)),
      horn: step % 600 < 20,
      look,
    });
  };
}

/** 32-bit FNV-1a over text and numbers kept to a tenth of a millimetre. */
function hasher() {
  let hash = 0x811c9dc5;
  const byte = (b: number) => (hash = Math.imul(hash ^ (b & 0xff), 0x01000193) >>> 0);
  return {
    number(value: number) {
      const n = Math.round(value * 1e4);
      for (let shift = 0; shift < 32; shift += 8) byte(n >> shift);
    },
    text(value: string) {
      for (let i = 0; i < value.length; i++) byte(value.charCodeAt(i));
    },
    get value() {
      return hash.toString(16).padStart(8, '0');
    },
  };
}

/** Drives `next` to its end and says what happened, in one line. */
function drive(part: Partial<SceneConfig>, next: (run: Sim) => () => DriveInput | null): string {
  const run = sim(part);
  const { world } = run;
  const hash = hasher();
  const read = next(run);
  let steps = 0;
  for (; steps < SECONDS / DT; steps++) {
    if (world.phase === 'rewind' && world.rewinds <= REWINDS) run.restart();
    if (world.phase !== 'driving') break;
    const sent = read();
    if (!sent) break;
    run.step(sent);
    const { player } = world;
    for (const value of [player.x, player.z, player.heading, player.speed]) hash.number(value);
    for (const actor of world.actors) for (const value of [actor.x, actor.z, actor.speed]) hash.number(value);
    for (const event of world.events) hash.text(JSON.stringify(event, (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 1e4) : v)));
  }
  return `${hash.value} ${world.phase} ${(steps * DT).toFixed(1)}s ${run.progress.u.toFixed(1)}m ${world.rewinds} rewinds`;
}

async function driveLevel(id: string): Promise<Record<string, string>> {
  const { level } = loadLevel(id);
  const demos: [string, Demo][] = Object.entries(await loadDemos(id));
  const found: Record<string, string> = {};
  for (const pass of level.passes) {
    for (const { id: variant } of pass.variants) {
      const scene = { levelId: id, pass: pass.id, variant, vehicle: level.defaults.vehicle, gearbox: 'auto' as const };
      found[`${pass.id}/${variant}/pilot`] = drive({ ...scene, pathHelp: 'full' }, pilot);
      for (const [key, demo] of demos) {
        const [, p, v, vehicle] = key.split('/');
        if (p !== pass.id || v !== variant) continue;
        const part = { ...scene, vehicle: vehicle as SceneConfig['vehicle'], pathHelp: demo.pathHelp };
        found[`${pass.id}/${variant}/${vehicle}`] = drive(part, () => replay(demo.frames));
      }
    }
  }
  return found;
}

function cards(): Record<string, number> {
  const found: Record<string, number> = {};
  for (const card of CARD_IDS) {
    const { level: id, pass } = CARDS[card];
    const { level, roads } = loadLevel(id);
    for (const vehicle of Object.values(VEHICLES)) found[`${card}/${vehicle.id}`] = cardFingerprint(level, pass, roads, vehicle);
  }
  return found;
}

function compare(name: string, found: object): void {
  const file = new URL(`${name}.json`, dir);
  if (renew.includes(name) || renew.includes('all')) writeFileSync(file, `${JSON.stringify(found, null, 2)}\n`);
  expect(existsSync(file), `no golden file; run with GOLDEN=${name}`).toBe(true);
  expect(found).toEqual(JSON.parse(readFileSync(file, 'utf8')));
}

/** One file of `of` side by side, so that the whole takes a fraction of the time. */
export function golden(part: number, of: number): void {
  test.each(LEVELS.filter((_, i) => i % of === part))('level %s drives as it did', { timeout: 600_000 }, async (id) => {
    compare(id, await driveLevel(id));
  });
  if (part !== 0) return;
  test("the friends' cards keep their fingerprints", () => compare('cards', cards()));
  test('every golden file has its level', () => {
    const files = readdirSync(dir).map((file) => file.replace('.json', ''));
    expect(files.filter((name) => name !== 'cards' && !LEVELS.includes(name))).toEqual([]);
  });
}
