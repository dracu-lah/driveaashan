/** One button for each sound, to judge by ear. */
import licences from '../../../ASSET-LICENSES.csv?raw';
import { REACTIONS, SITUATIONS, type Situation } from '../../../src/audio/reactions.ts';
import { ownSounds, Player } from '../../../src/audio/player.ts';
import { FILES, type FileId } from '../../../src/audio/sounds.ts';
import { EFFECTS, type EffectId } from '../../../src/audio/synth/effects.ts';
import { FUNNY, type FunnyId } from '../../../src/audio/synth/funny.ts';
import { VEHICLE_SOUNDS, type VehicleSoundId } from '../../../src/audio/synth/vehicle.ts';
import { VEHICLES } from '../../../src/sim/vehicle/index.ts';

const USES: Record<FileId | EffectId | VehicleSoundId | 'hump' | 'thud', string> = {
  engineIdle: 'own car engine, low revs',
  engineMid: 'own car engine, and other cars',
  engineHigh: 'own car engine, high revs',
  engineScooter: 'scooters',
  engineMotorcycle: 'motorcycle',
  engineAuto: 'auto-rickshaws',
  engineBus: 'buses',
  engineLorry: 'lorries',
  hornCar: 'car horn',
  hornCycle: 'bicycle bell',
  hornBus: 'bus horn',
  hornScooter: 'scooter horn',
  hornMotorcycle: 'motorcycle horn',
  hornAuto: 'auto-rickshaw horn',
  hornLorry: 'lorry horn',
  start: 'engine starts',
  stop: 'engine stops or stalls',
  handbrake: 'handbrake',
  gear: 'gear change',
  indicator: 'indicator tick',
  squeal: 'hard braking',
  birds: 'village background, and the silence after the horn',
  rain: 'rain',
  wiper: 'wipers in rain',
  belt: 'belt, before first pulling away',
  hen: 'village background, now and then',
  tap: 'a button on a menu or card',
  star: 'each star',
  crossingBell: 'level crossing bell, while a gate is not open',
  train: 'a train moving at a crossing',
  hump: 'wheels over a hump',
  thud: 'contact',
  airHiss: 'air brake let off',
  airDoor: 'bus or lorry door, air',
  doorClunk: 'door of a van or goods carrier',
  airBuzzer: 'low air warning',
  busBell: 'bus door shuts: the conductor rings twice',
  engineElectric: 'electric auto-rickshaw motor',
  brakePads: 'brake pads rubbing while braking',
  brakeSettle: 'coming to rest on the brake',
};

const player = new Player('/');
const body = document.querySelector('tbody')!;

function source(file: string): string {
  const row = licences.split('\n').find((line) => line.startsWith(`public/audio/fx/${file},`));
  return row?.match(/(CC0|CC BY [\d.]+)/)?.[0] ? `file, ${row.match(/(CC0|CC BY [\d.]+)/)![0]}: ${row.match(/https:\/\/(?!creativecommons)[^,"\s]+/)?.[0]}` : 'file, no licence row';
}

async function ready(): Promise<void> {
  await player.unlock();
  await player.prepare();
}

function row(label: string, from: string, where: string, play: () => void): void {
  const button = document.createElement('button');
  button.textContent = label;
  button.addEventListener('click', async () => {
    await ready();
    play();
  });
  const tr = body.insertRow();
  tr.insertCell().append(button);
  tr.insertCell().textContent = from;
  tr.insertCell().textContent = where;
}

const privateFiles: string[] = await fetch('/sounds-private/index.json')
  .then((response) => response.json())
  .catch(() => []);
const own = (name: string): string =>
  privateFiles.filter((file) => new RegExp(`^${name}(-[\\w-]+)?\\.(mp3|ogg|wav|m4a)$`).test(file)).join(', sounds-private/');
const made = (name: string, otherwise: string): string =>
  own(name) ? `replaced by sounds-private/${own(name)}` : otherwise;

/** Longest made sound, and a breath. */
const STEP = 2400;

/** A situation's clip, or each of its made sounds in turn. Returns how long that takes. */
function situation(id: Situation): number {
  if (player.auditionClip(id)) return STEP;
  const { sounds } = REACTIONS[id];
  sounds.forEach((sound, i) => setTimeout(() => player.audition(sound), i * STEP));
  return sounds.length * STEP;
}

document.querySelector('#all')!.addEventListener('click', async () => {
  await ready();
  let at = 0;
  for (const id of SITUATIONS) {
    setTimeout(() => {
      const button = [...document.querySelectorAll('button')].find((b) => b.textContent === id)!;
      button.focus();
      button.scrollIntoView({ block: 'center' });
      situation(id);
    }, at);
    at += REACTIONS[id].sounds.length * STEP;
  }
});

for (const id of SITUATIONS) {
  row(id, made(id, `made in code: ${REACTIONS[id].sounds.join(', ')}`), `Reaction: ${REACTIONS[id].when}`, () => situation(id));
}
for (const id of Object.keys(FUNNY) as FunnyId[]) {
  const used = SITUATIONS.filter((s) => (REACTIONS[s].sounds as readonly FunnyId[]).includes(id));
  row(id, made(id, 'made in code'), `Reaction sound: ${used.join(', ') || 'not used'}`, () => player.audition(id));
}
for (const id of Object.keys(EFFECTS) as EffectId[]) row(id, 'made in code', USES[id], () => player.audition(id));
for (const id of ['hump', 'thud'] as const) row(id, 'made in code', USES[id], () => player.audition(id));
for (const id of Object.keys(VEHICLE_SOUNDS) as VehicleSoundId[]) row(id, 'made in code', USES[id], () => player.audition(id));
for (const vehicle of Object.values(VEHICLES)) {
  const { engine, horn } = ownSounds(vehicle);
  row(`${vehicle.id} horn`, horn, `${vehicle.id}: engine ${engine ?? 'engineIdle, engineMid and engineHigh'}`, () => player.audition(horn));
}
for (const id of Object.keys(FILES) as FileId[]) row(id, source(FILES[id]), USES[id], () => player.audition(id));
