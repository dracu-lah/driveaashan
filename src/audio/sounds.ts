/** The sound files, and the keys and words of the chips that show a sound on screen. */

export type Direction = 'ahead' | 'behind' | 'left' | 'right';
export type Vehicle = 'car' | 'scooter' | 'lorry' | 'bus' | 'auto' | 'cycle';

export type ChipKey =
  | `chip.horn.${Vehicle}.${Direction}`
  | `chip.engine.${Exclude<Vehicle, 'cycle'>}.${Direction}`
  | 'chip.gravel.left'
  | 'chip.gravel.right'
  | 'chip.squeal'
  | 'chip.contact'
  | 'chip.stall'
  | 'chip.airLow'
  | 'chip.airLock'
  | 'chip.bell';

/** Files in `public/audio/fx/`. Gravel, rolling tyres, hump, thud and `synth/` are made in code. */
export const FILES = {
  engineIdle: 'engine-idle.wav',
  engineMid: 'engine-mid.wav',
  engineHigh: 'engine-high.wav',
  hornCar: 'horn-car.ogg',
  hornCycle: 'horn-cycle.wav',
  hornBus: 'horn-bus.ogg',
  start: 'engine-start.ogg',
  stop: 'engine-stop.ogg',
  handbrake: 'handbrake.ogg',
  gear: 'gear.ogg',
  indicator: 'indicator.mp3',
  squeal: 'squeal.ogg',
  birds: 'birds.ogg',
  rain: 'rain.ogg',
  engineScooter: 'engine-scooter.ogg',
  engineMotorcycle: 'engine-motorcycle.ogg',
  engineBus: 'engine-bus.ogg',
  engineLorry: 'engine-lorry.ogg',
} as const;

export type FileId = keyof typeof FILES;

/** English chip words, not yet approved by anyone. The text files replace them. */
export function chipFallback(key: ChipKey): string {
  const [, family, a, b] = key.split('.');
  const word = (s: string) => s[0].toUpperCase() + s.slice(1);
  if (family === 'horn') return `${a === 'car' ? 'Horn' : `${word(a)} horn`}, ${b}`;
  if (family === 'engine') return `${word(a)}, ${b}`;
  if (family === 'gravel') return `Gravel, ${a}`;
  const single: Record<string, string> = {
    squeal: 'Tyres squealing', contact: 'Bump', stall: 'Engine stopped',
    airLow: 'Low air', airLock: 'Low air, parking brake on', bell: 'Bell',
  };
  return single[family] ?? family;
}
