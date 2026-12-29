/** Web Audio output. Every method is safe to call when there is no context. */
import type { ActorType, Vehicle } from '../sim/types.ts';
import type { Frame, Shot } from './cues.ts';
import type { Heard } from './funny.ts';
import { REACTIONS, STOP_CUES, type Situation, type StopCue } from './reactions.ts';
import { FILES, type FileId } from './sounds.ts';
import { RATE } from './synth/dsp.ts';
import { EFFECTS, type EffectId } from './synth/effects.ts';
import { FUNNY, type FunnyId } from './synth/funny.ts';
import { presence } from './synth/presence.ts';
import { STOP, type StopId } from './synth/stop.ts';
import { VEHICLE_SOUNDS, type VehicleSoundId } from './synth/vehicle.ts';

/** About -6 dB, for the own car while a voice line plays. */
const DUCK = 0.5;

/** Single sounds that are lost under an engine at their own level. */
const LIFT: Partial<Record<Shot['sound'], number>> = {
  indicator: 5,
  stop: 2.5,
  doorClunk: 1.6,
  belt: 1.5,
  airHiss: 1.3,
  brakeSettle: 1.3,
};

/** Loudest sample that leaves the game, -1 dB. */
const CEILING = 0.89;
/** Under this the limiter changes nothing. */
const KNEE = 0.7;

/**
 * Many sounds at once bend into the ceiling instead of clipping. The input is
 * halved before it, so that the curve reaches to twice full scale.
 */
function limiter(context: AudioContext): AudioNode {
  const curve = Float32Array.from({ length: 2049 }, (_, i) => {
    const x = (i - 1024) / 512;
    const over = Math.abs(x) - KNEE;
    return over <= 0 ? x : Math.sign(x) * (KNEE + (CEILING - KNEE) * Math.tanh(over / (CEILING - KNEE)));
  });
  const input = new GainNode(context, { gain: 0.5 });
  input.connect(new WaveShaperNode(context, { curve })).connect(context.destination);
  return input;
}

type MadeId = EffectId | FunnyId | StopId | VehicleSoundId;
type SampleId = FileId | MadeId;

/** 0 to 1 each. */
export interface Volumes {
  vehicles: number;
  /** The instructor. */
  voice: number;
  funny: number;
}

/** `name.ext`, or `name-anything.ext` to have several for one name. */
const CLIP = /^([A-Za-z]+)(?:-[\w-]+)?\.(?:mp3|ogg|wav|m4a)$/;

/** Engine loop of another road user by its type. */
const OTHERS: Partial<Record<ActorType, SampleId>> = {
  scooter: 'engineScooter',
  auto: 'engineAuto',
  bus: 'engineBus',
  lorry: 'engineLorry',
};

/** Engine loop of the own vehicle by its `sound` key. A car mixes three recordings instead. */
const ENGINES: Record<string, SampleId> = {
  singleStepless: 'engineScooter',
  single: 'engineMotorcycle',
  singleDiesel: 'engineAuto',
  electric: 'engineElectric',
  smallDiesel: 'engineLorry',
  bigDieselAir: 'engineLorry',
};

/** Loops that get harmonics for a small speaker. */
const ENGINE_LOOPS = new Set<SampleId>([
  'engineIdle', 'engineMid', 'engineHigh', 'engineScooter', 'engineMotorcycle',
  'engineBus', 'engineLorry', 'engineAuto', 'engineElectric',
]);

function speakUp(id: SampleId, buffer: AudioBuffer): void {
  if (!ENGINE_LOOPS.has(id)) return;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    data.set(presence(data, buffer.sampleRate));
  }
}

export function ownSounds(vehicle: Vehicle): { engine?: SampleId; horn: SampleId } {
  const { family, id, sound } = vehicle;
  const bus = /bus/i.test(id);
  const horns = {
    car: 'hornCar',
    threeWheeler: 'hornAuto',
    heavy: bus ? 'hornBus' : 'hornLorry',
    twoWheeler: id === 'scooter' ? 'hornScooter' : 'hornMotorcycle',
  } as const;
  return { engine: bus && sound === 'bigDieselAir' ? 'engineBus' : ENGINES[sound], horn: horns[family] };
}

interface Loop {
  source: AudioBufferSourceNode;
  gain: GainNode;
  pan: StereoPannerNode;
  filter: BiquadFilterNode;
}

export class Player {
  context: AudioContext | null = null;
  /** Names of the one-shots started so far, newest last. */
  readonly played: string[] = [];
  private base: string;
  private buffers = new Map<FileId, AudioBuffer>();
  private made = new Map<MadeId, AudioBuffer>();
  private preparing: Promise<void> | null = null;
  /** Files from `sounds-private/`, by the situation or sound they are named after. */
  readonly replaced = new Map<string, string[]>();
  private clips = new Map<string, AudioBuffer[]>();
  private clipTurn = 0;
  private voices = new Map<string, AudioBuffer>();
  private loops = new Map<string, Loop>();
  private noise: AudioBuffer | null = null;
  private buses!: Record<keyof Volumes, GainNode>;
  private volumes: Volumes = { vehicles: 1, voice: 1, funny: 1 };
  /** Own car. Lowered under a voice line; other vehicles never are. */
  private own!: GainNode;
  private voice: AudioBufferSourceNode | null = null;

  constructor(base: string) {
    this.base = base;
  }

  /** Must be called inside the tap itself. Resolves when the files are loaded. */
  unlock(): Promise<void> {
    if (this.context) {
      this.resume();
      return Promise.resolve();
    }
    try {
      // An iPhone with its ring switch on silent mutes Web Audio unless it is told this is playback.
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
      if (session) session.type = 'playback';
      const context = new AudioContext();
      this.context = context;
      const master = limiter(context);
      const bus = (gain: number) => {
        const node = new GainNode(context, { gain });
        node.connect(master);
        return node;
      };
      const { vehicles, voice, funny } = this.volumes;
      this.buses = { vehicles: bus(vehicles), voice: bus(voice), funny: bus(funny) };
      this.own = new GainNode(context);
      this.own.connect(this.buses.vehicles);
      const silent = new AudioBufferSourceNode(context, { buffer: context.createBuffer(1, 1, context.sampleRate) });
      silent.connect(context.destination);
      silent.start();
      this.resume();
      this.noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const data = this.noise.getChannelData(0);
      // Fixed sequence: noise needs no real randomness.
      for (let i = 0, n = 1; i < data.length; i++) {
        n = (n * 48271) % 2147483647;
        data[i] = (n / 2147483647) * 2 - 1;
      }
    } catch {
      this.context = null;
      return Promise.resolve();
    }
    return Promise.all(
      (Object.keys(FILES) as FileId[]).map(async (id) => {
        const buffer = await this.load(`audio/fx/${FILES[id]}`);
        if (!buffer) return;
        speakUp(id, buffer);
        this.buffers.set(id, buffer);
      }),
    ).then(() => undefined);
  }

  setVolumes(volumes: Volumes): void {
    this.volumes = volumes;
    if (!this.context) return;
    for (const name of Object.keys(volumes) as (keyof Volumes)[]) this.buses[name].gain.value = volumes[name];
  }

  volume(name: keyof Volumes): number | undefined {
    return this.context ? this.buses[name].gain.value : undefined;
  }

  resume(): void {
    // Also covers Safari's `interrupted` after a phone call.
    if (this.context && this.context.state !== 'running') this.context.resume().catch(() => {});
  }

  suspend(): void {
    this.context?.suspend().catch(() => {});
  }

  /** Makes the funny sounds, once. Call when the first drive has started. */
  prepare(): Promise<void> {
    if (!this.context) return Promise.resolve();
    return (this.preparing ??= this.makeFunny());
  }

  private async makeFunny(): Promise<void> {
    // One at a time: all at once stops the picture for seconds on a slow phone.
    for (const id of Object.keys(FUNNY) as FunnyId[]) {
      this.sample(id);
      await new Promise((next) => setTimeout(next));
    }
    // Local clips from `sounds-private/`, on the dev server only. No build has this code.
    if (!import.meta.env.DEV) return;
    const names: string[] = await fetch(`${this.base}sounds-private/index.json`)
      .then((response) => response.json())
      .catch(() => []);
    for (const name of names.sort()) {
      const id = CLIP.exec(name)?.[1];
      if (!id || !(Object.hasOwn(FUNNY, id) || Object.hasOwn(REACTIONS, id))) continue;
      const buffer = await this.load(`sounds-private/${name}`);
      if (!buffer) continue;
      this.clips.set(id, [...(this.clips.get(id) ?? []), buffer]);
      this.replaced.set(id, [...(this.replaced.get(id) ?? []), name]);
    }
  }

  /** A button or a star, never over a voice line. */
  play(sound: 'tap' | 'star', after = 0): void {
    if (!this.context || this.voice) return;
    this.start(this.sample(sound), sound, after, this.buses.vehicles);
  }

  cue(name: StopCue): void {
    if (!this.context) return;
    const { sound, voice } = STOP_CUES[name] as { sound: SampleId; voice?: boolean };
    this.start(this.sample(sound), sound, 0, this.buses[voice ? 'voice' : 'vehicles']);
  }

  /** A reaction, never over a voice line. A recorded clip for the situation or the sound comes first. */
  react({ situation, sound }: Heard, after = 0): void {
    if (!this.context || this.voice) return;
    this.start(this.clip(situation) ?? this.clip(sound) ?? this.sample(sound), sound, after, this.buses.funny);
  }

  private clip(name: string): AudioBuffer | undefined {
    const own = this.clips.get(name);
    return own?.[this.clipTurn++ % own.length];
  }

  /** Any one sound, for the sound check page. */
  audition(sound: SampleId | 'hump' | 'thud'): void {
    if (!this.context) return;
    if (sound === 'hump' || sound === 'thud') return this.shot({ sound });
    const funny = Object.hasOwn(FUNNY, sound);
    const buffer = (funny ? this.clip(sound) : undefined) ?? this.sample(sound);
    this.start(buffer, sound, 0, this.buses[funny ? 'funny' : 'vehicles']);
  }

  /** The recorded clips for a situation, for the sound check page. False if there is none. */
  auditionClip(situation: Situation): boolean {
    const buffer = this.context ? this.clip(situation) : undefined;
    if (buffer) this.start(buffer, situation, 0, this.buses.funny);
    return !!buffer;
  }

  private start(buffer: AudioBuffer | undefined, name: string, after: number, output: AudioNode): void {
    const context = this.context!;
    if (!buffer) return;
    const source = new AudioBufferSourceNode(context, { buffer });
    source.connect(new GainNode(context, { gain: 0.6 })).connect(output);
    source.start(context.currentTime + after);
    this.played.push(name);
  }

  /** A loaded file, or a sound made in code on first need. */
  private sample(id: SampleId): AudioBuffer | undefined {
    if (Object.hasOwn(FILES, id)) return this.buffers.get(id as FileId);
    const key = id as MadeId;
    let buffer = this.made.get(key);
    if (!buffer) {
      const data = { ...EFFECTS, ...FUNNY, ...STOP, ...VEHICLE_SOUNDS }[key]();
      buffer = this.context!.createBuffer(1, data.length, RATE);
      buffer.getChannelData(0).set(data);
      speakUp(id, buffer);
      this.made.set(key, buffer);
    }
    return buffer;
  }

  get loaded(): number {
    return this.buffers.size;
  }

  rate(key: string): number | undefined {
    return this.loops.get(key)?.source.playbackRate.value;
  }

  level(key: string): number {
    return this.loops.get(key)?.gain.gain.value ?? 0;
  }

  async loadVoices(folder: string, names: string[]): Promise<void> {
    this.voices.clear();
    await Promise.all(
      names.map(async (name) => {
        const buffer = await this.load(`audio/voice/${folder}/${name}`);
        if (buffer) this.voices.set(name, buffer);
      }),
    );
  }

  /** A new line replaces the old one. A missing file is silence. */
  say(name: string): void {
    this.hushVoice();
    const buffer = this.voices.get(name);
    if (!this.context || !buffer) return;
    const source = new AudioBufferSourceNode(this.context, { buffer });
    source.connect(this.buses.voice);
    source.onended = () => {
      if (this.voice === source) this.hushVoice();
    };
    this.voice = source;
    this.own.gain.setTargetAtTime(DUCK, this.context.currentTime, 0.05);
    source.start();
    this.played.push(`voice:${name}`);
  }

  private hushVoice(): void {
    const source = this.voice;
    if (!source || !this.context) return;
    this.voice = null;
    source.stop();
    this.own.gain.setTargetAtTime(1, this.context.currentTime, 0.2);
  }

  render(frame: Frame, car: Vehicle): void {
    if (!this.context) return;
    const quiet = frame.hush ? 0.35 : 1;
    const sounds = ownSounds(car);
    if (sounds.engine) {
      const rpm = frame.rpm ?? 0;
      // An electric motor is silent at rest and rises with the road speed.
      const electric = car.sound === 'electric';
      const running = electric ? Math.min(1, frame.speed) : rpm && 1;
      const level = running * (0.3 + 0.3 * frame.throttle) * quiet;
      const pitch = electric ? 0.5 + frame.speed / 9 : 0.6 + rpm / car.engine.peakRpm;
      this.loop('engine', sounds.engine, level, { rate: Math.min(Math.max(pitch, 0.5), 2) });
    } else this.engine(frame, car, quiet);
    this.loop('horn', sounds.horn, frame.horn ? 0.8 : 0, { loopStart: 0.1, loopEnd: 0.4 });
    this.loop('buzzer', 'airBuzzer', frame.buzzer ? 0.5 : 0);
    this.loop('birds', 'birds', frame.hush ? 0.7 : 0.25);
    this.loop('rain', 'rain', frame.rain ? 0.5 : 0);
    this.loop('squeal', 'squeal', frame.squeal ? 0.2 : 0);
    // Road noise sits where a phone can play it, and dulls as the brake loads the tyres.
    this.loop('tyres', null, Math.min(frame.speed / 16, 1) * 0.35 * quiet, { band: 800 - 350 * frame.brake });
    const rubbing = frame.speed > 0.15 ? frame.brake : 0;
    const nearStop = 1 - Math.min(frame.speed / 8, 1);
    this.loop('pads', 'brakePads', rubbing * (0.25 + 0.3 * nearStop) * quiet, {
      rate: 0.75 + Math.min(frame.speed / 20, 0.5),
    });
    this.loop('gravel', null, frame.gravel ? 0.45 : 0, { cutoff: 2500, pan: frame.gravel * 0.7 });

    const heard = new Set<string>();
    for (const other of frame.others) {
      const key = `other:${other.id}`;
      heard.add(key);
      this.loop(key, OTHERS[other.type] ?? 'engineMid', other.gain * 0.5, {
        rate: other.type === 'car' ? 0.9 : 1,
        pan: other.pan,
        cutoff: other.muffled ? 700 : 20000,
        output: this.buses.vehicles,
      });
    }
    for (const [key, loop] of this.loops) {
      if (!key.startsWith('other:') || heard.has(key)) continue;
      loop.source.stop();
      this.loops.delete(key);
    }

    for (const shot of frame.shots) this.shot(shot);
  }

  /** Stops every loop, for leaving a scene. */
  stop(): void {
    for (const loop of this.loops.values()) loop.source.stop();
    this.loops.clear();
    this.hushVoice();
  }

  /** Three recordings crossfaded by rpm and shifted to it. Reference rpm per file is chosen by hand. */
  private engine(frame: Frame, car: Vehicle, quiet: number): void {
    const idle = car.engine.idleRpm;
    const refs = [idle, car.engine.peakRpm * 0.6, car.engine.peakRpm];
    const rpm = frame.rpm === null ? null : Math.max(frame.rpm, idle * 0.5);
    (['engineIdle', 'engineMid', 'engineHigh'] as const).forEach((file, i) => {
      let mix = 0;
      if (rpm !== null) {
        const at = Math.min(Math.max(rpm, refs[0]), refs[2]);
        const span = at < refs[i] ? refs[i] - refs[i - 1] : refs[i + 1] - refs[i];
        mix = Math.max(0, 1 - Math.abs(at - refs[i]) / (span || 1));
      }
      this.loop(file, file, mix * (0.3 + 0.3 * frame.throttle) * quiet, {
        rate: rpm === null ? 1 : Math.min(Math.max(rpm / refs[i], 0.5), 2),
      });
    });
  }

  /** Starts the loop on first need and then only moves its settings. A null file is noise. */
  private loop(
    key: string,
    file: SampleId | null,
    level: number,
    set: {
      rate?: number;
      pan?: number;
      cutoff?: number;
      /** A band around this many Hz, in place of the low-pass. */
      band?: number;
      loopStart?: number;
      loopEnd?: number;
      output?: AudioNode;
    } = {},
  ): void {
    const context = this.context!;
    let loop = this.loops.get(key);
    if (!loop) {
      const buffer = file ? this.sample(file) : this.noise;
      if (!buffer || level === 0) return;
      const source = new AudioBufferSourceNode(context, {
        buffer,
        loop: true,
        loopStart: set.loopStart ?? 0,
        loopEnd: set.loopEnd ?? 0,
      });
      const filter = new BiquadFilterNode(context, {
        type: set.band ? 'bandpass' : 'lowpass',
        frequency: set.band ?? set.cutoff ?? 20000,
        Q: set.band ? 0.5 : 1,
      });
      const gain = new GainNode(context, { gain: 0 });
      const pan = new StereoPannerNode(context);
      source.connect(filter).connect(gain).connect(pan).connect(set.output ?? this.own);
      source.start();
      loop = { source, gain, pan, filter };
      this.loops.set(key, loop);
    }
    const now = context.currentTime;
    loop.gain.gain.setTargetAtTime(level, now, 0.05);
    loop.source.playbackRate.setTargetAtTime(set.rate ?? 1, now, 0.05);
    loop.pan.pan.setTargetAtTime(set.pan ?? 0, now, 0.05);
    loop.filter.frequency.setTargetAtTime(set.band ?? set.cutoff ?? 20000, now, 0.05);
  }

  private shot({ sound, rate = 1, gain = 0.7, pan = 0, muffled, length }: Shot): void {
    const context = this.context!;
    const synth = sound === 'hump' || sound === 'thud';
    const buffer = synth ? this.noise : this.sample(sound);
    if (!buffer) return;
    const source = new AudioBufferSourceNode(context, { buffer, playbackRate: rate });
    const loud = gain * (LIFT[sound] ?? 1);
    const level = new GainNode(context, { gain: loud });
    const filter = new BiquadFilterNode(context, {
      type: 'lowpass',
      frequency: synth ? (sound === 'hump' ? 600 : 800) : muffled ? 900 : 20000,
    });
    source
      .connect(filter)
      .connect(level)
      .connect(new StereoPannerNode(context, { pan }))
      .connect(sound.startsWith('horn') ? this.buses.vehicles : this.own);
    const now = context.currentTime;
    if (synth) {
      level.gain.setValueAtTime(loud * 2, now);
      level.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    }
    source.start(now);
    if (synth || length) source.stop(now + (synth ? 0.3 : length!));
    this.played.push(sound);
  }

  private async load(path: string): Promise<AudioBuffer | null> {
    try {
      const response = await fetch(this.base + path);
      if (!response.ok) return null;
      return await this.context!.decodeAudioData(await response.arrayBuffer());
    } catch {
      return null;
    }
  }
}
