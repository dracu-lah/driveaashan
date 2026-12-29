import { describe, expect, it } from 'vitest';
import { AFTER_SLIP, Funny, stateOf } from '../../src/audio/funny.ts';
import { REACTIONS, SITUATIONS, type Situation } from '../../src/audio/reactions.ts';
import { band, RATE } from '../../src/audio/synth/dsp.ts';
import { EFFECTS } from '../../src/audio/synth/effects.ts';
import { FUNNY } from '../../src/audio/synth/funny.ts';
import type { SimEvent, World } from '../../src/sim/types.ts';

const energy = (data: Float32Array) => data.reduce((sum, x) => sum + x * x, 0);

/** Only the fields the reactions read. */
function world(part: Record<string, unknown> = {}): World {
  return {
    time: 10,
    attempt: 1,
    phase: 'driving',
    config: { pass: 'A' },
    level: {},
    roads: { p: { stations: { original: [0, 300] }, landmarks: [{ kind: 'masjid', s: 185 }] } },
    player: { piece: 'p', s: 0, x: 0, z: 0, heading: 0, speed: 0, engineOn: true },
    sight: { vSafe: 10 },
    actors: [],
    events: [],
    ...part,
  } as unknown as World;
}

const mistake = (rule: string, result = 'mention') => ({ type: 'mistake', mistake: { rule, result } }) as unknown as SimEvent;
const stall = { type: 'stall' } as SimEvent;

/** Every chance succeeds, and the clock is the world's time. */
const listener = (w: World) => new Funny(() => 0, () => w.time);

/** One step with these events, then quiet steps until `seconds` have passed. */
function run(funny: Funny, w: World, events: SimEvent[], seconds = 2) {
  const heard: Situation[] = [];
  for (let i = 0; i <= seconds * 10; i++) {
    w.events = i === 0 ? events : [];
    funny.watch(w);
    const next = funny.next(w, stateOf(w));
    if (next) heard.push(next.situation);
    w.time += 0.1;
  }
  return heard;
}

describe('sounds made in code', () => {
  it('are audible, short and never clip', () => {
    for (const [name, make] of Object.entries({ ...FUNNY, ...EFFECTS })) {
      const data = make();
      const peak = data.reduce((max, x) => Math.max(max, Math.abs(x)), 0);
      expect(peak, name).toBeGreaterThan(0.25);
      expect(peak, name).toBeLessThanOrEqual(0.81);
      expect(data.length, name).toBeLessThanOrEqual(RATE * 2.2);
    }
  });

  it('"faah" has its weight where an "aah" vowel has it', () => {
    const vowel = FUNNY.faah().slice(RATE * 0.3, RATE * 1);
    const at = (hz: number) => energy(band(vowel, hz, 8));
    expect(at(750)).toBeGreaterThan(at(350) * 2);
    expect(at(1150)).toBeGreaterThan(at(1900) * 2);
  });
});

describe('the table of reactions', () => {
  it('has a chance, a gap and a limit for every situation, and known sounds', () => {
    for (const id of SITUATIONS) {
      const { sounds, chance, gap, most, only } = REACTIONS[id];
      expect(sounds.length && sounds.every((s) => s in FUNNY), id).toBeTruthy();
      expect(chance > 0 && chance <= 1 && gap > 0 && most >= 1 && only.length > 0, id).toBe(true);
    }
  });

  it('plays nothing while the learner must act, whatever happens', () => {
    const w = world();
    w.player.speed = 5;
    const funny = listener(w);
    for (const id of SITUATIONS) expect(funny.pick(id, w, 'moving' as never), id).toBeNull();
    const events = [stall, mistake('hornOveruse'), mistake('humpSpeed'), mistake('notInBay'), mistake('missedStopBox')];
    expect(run(funny, w, events, 12)).toEqual([]);
  });

  it('keeps jokes and praise out of a freeze', () => {
    for (const id of SITUATIONS) expect(REACTIONS[id].only, id).not.toContain('freeze');
  });

  it('uses no sound of dismay for a clean stop, and no trombone for crooked parking', () => {
    expect(REACTIONS.cleanPass.sounds).not.toContain('ayyo');
    expect(REACTIONS.crookedPark.sounds).not.toContain('trombone');
  });
});

describe('reactions', () => {
  it('wait a moment after the slip and for the car to stand', () => {
    const w = world();
    w.player.speed = 2;
    const funny = listener(w);
    expect(run(funny, w, [stall], 1)).toEqual([]);
    w.player.speed = 0;
    expect(run(funny, w, [])).toEqual(['stalled']);
    const soon = listener(w);
    expect(run(soon, w, [stall], AFTER_SLIP - 0.2)).toEqual([]);
  });

  it('play once a drive, and one joke in a scene', () => {
    const w = world();
    const funny = listener(w);
    expect(run(funny, w, [stall])).toEqual(['stalled']);
    w.time += 100;
    expect(run(funny, w, [stall])).toEqual([]);
    expect(run(funny, w, [mistake('hornOveruse')])).toEqual([]);
    const next = world({ time: w.time });
    expect(run(funny, next, [stall])).toEqual(['stalled']);
  });

  it('keep their shortest time apart, across scenes, and follow their chance', () => {
    let now = 0;
    const funny = new Funny(() => 0.5, () => now);
    const pick = (id: Situation) => {
      const w = world();
      funny.watch(w);
      return funny.pick(id, w, REACTIONS[id].only[0]);
    };
    expect(pick('nearMissGood')).toBeNull();
    expect(pick('stalled')).not.toBeNull();
    now = REACTIONS.stalled.gap - 1;
    expect(pick('stalled')).toBeNull();
    now = REACTIONS.stalled.gap;
    expect(pick('stalled')).not.toBeNull();
  });

  it('stay silent after anything serious, until the next attempt', () => {
    for (const event of [{ type: 'contact', with: 'x', part: 'front' } as SimEvent, mistake('tooFast', 'rewind')]) {
      const w = world({ actors: [{ id: 'x', type: 'animal', x: 90, z: 0, heading: 0, speed: 0 }] });
      const funny = listener(w);
      expect(run(funny, w, [event, mistake('missedStopBox')])).not.toContain('missedBox');
      w.attempt = 2;
      expect(run(funny, w, [mistake('missedStopBox')], 4)).toEqual(['missedBox']);
    }
  });

  it('never react to touching a person or an animal', () => {
    const w = world({ actors: [{ id: 'a', type: 'walker', x: 90, z: 0, heading: 0, speed: 0 }] });
    expect(run(listener(w), w, [{ type: 'contact', with: 'a', part: 'front' } as SimEvent])).toEqual([]);
  });

  it('stay silent near a walker or an animal, and after a hint', () => {
    for (const part of [{ actors: [{ type: 'walker', x: 5, z: -5 }] }, { actors: [{ type: 'animal', x: 0, z: -20 }] }, {}]) {
      const w = world(part);
      expect(run(listener(w), w, [{ type: 'hint', text: 'x' } as unknown as SimEvent, stall].slice('actors' in part ? 1 : 0))).toEqual([]);
    }
  });

  it('stay silent near the masjid and in quiet zones', () => {
    const at = (s: number, level = {}) => {
      const w = world({ level });
      w.player.s = s;
      return run(listener(w), w, [stall]);
    };
    expect(at(120)).toEqual([]);
    expect(at(260)).toEqual([]);
    expect(at(20)).toEqual(['stalled']);
    expect(at(20, { quiet: [{ piece: 'p', from: 0, to: 50 }] })).toEqual([]);
  });

  it('notice a bus rushing past and patient waiting', () => {
    const bus = { id: 'b', type: 'bus', x: 4, z: 0, heading: Math.PI, speed: 10 };
    const rushed = world({ actors: [bus] });
    expect(run(listener(rushed), rushed, [])).toEqual(['busRush']);
    const waited = world({ actors: [{ ...bus, type: 'car', x: 12, speed: 3 }] });
    expect(run(listener(waited), waited, [], 7)).toEqual(['waiting']);
  });
});
