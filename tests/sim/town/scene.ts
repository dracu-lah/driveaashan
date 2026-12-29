/** Test scenes of lights, a gate and an open crossing on the real town roads. */
import { readFileSync } from 'node:fs';
import { withBoxes } from '../../../src/sim/town/box.ts';
import type { Box, Lamp, Level, PieceId, PieceRef, Road, Station } from '../../../src/sim/types.ts';
import { loadLevel } from '../../drive/scene.ts';

const read = <T>(name: string): T => JSON.parse(readFileSync(new URL(`../../../roads/${name}.json`, import.meta.url), 'utf8')) as T;

const at = (piece: PieceId, s: number): Station => ({ piece, s });

function scene(pieces: PieceId[], boxes: string[], path: PieceRef[], pass: object, actors: object[], beats: object[]) {
  const loaded = loadLevel('town.1').level;
  const found = boxes.map((name) => read<Box>(name));
  const ids = [...new Set([...pieces, ...path.map((p) => p.piece), ...found.flatMap((b) => [...b.arms, ...b.turns])])];
  const level = {
    ...loaded,
    roads: ids,
    boxes,
    blockers: [],
    props: [],
    passes: [{
      id: 'A', prompted: false, path,
      start: { piece: path[0]!.piece, s: 20, t: -1.1, kmh: 0 },
      restart: { piece: path[0]!.piece, s: 25, t: -1.1, kmh: 0 },
      camera: [], beats, variants: [{ id: 'only', weight: 1, actors }],
      end: { piece: path.at(-1)!.piece, s: 60 },
      ...pass,
    }],
    rules: [
      { type: 'ranLine', then: 'rewind', text: 'town.stop_line' },
      { type: 'stoppedOnCrossing', then: 'rewind', text: 'town.stop_line' },
      { type: 'contact', then: 'rewind', text: 'contact.generic' },
    ],
  } as unknown as Level;
  return { level, roads: withBoxes(Object.fromEntries(ids.map((id) => [id, read<Road>(id)])), found) };
}

/** As a signal in a level: green, then amber 3 s, then red, then green again. */
export const signal = (id: string, change: Station, green = 0.1, red = 12): Lamp => ({
  id, kind: 'signal', first: 'green', change,
  steps: [
    ...(green > 0.1 ? [{ state: 'green' as const, seconds: green }] : []),
    { state: 'amber', seconds: 3 }, { state: 'red', seconds: red }, { state: 'green', seconds: 60 },
  ],
});

/** town.5: three lights, straight on, right, straight on. */
export function lights(lamps?: Lamp[], actors: object[] = []) {
  const path = ['town-l-stem', 'town-l1-s-n', 'town-l1-n', 'town-l2-s-e', 'town-l2-e', 'town-l3-s-n', 'town-l3-n'];
  const stops = [at('town-l-stem', 76), at('town-l1-n', 76), at('town-l2-e', 76)];
  const clears = [at('town-l1-n', 1), at('town-l2-e', 1), at('town-l3-n', 1)];
  return scene([], ['town-l1-box', 'town-l2-box', 'town-l3-box'], path.map((piece) => ({ piece })), {
    lines: stops.map((stop, i) => ({ id: `l${i + 1}`, at: stop, kind: 'signal', clear: clears[i], lamp: `s${i + 1}` })),
    lamps: lamps ?? [
      signal('s1', at('town-l-stem', 45)),
      signal('s2', at('town-l1-n', 30), 6),
      signal('s3', at('town-l2-e', 40), 3),
    ],
  }, actors, []);
}

/** A gate: warning 3 s, bar coming down 5 s, shut, open. */
export const gate = (change: Station, shut = 14): Lamp => ({
  id: 'gate', kind: 'gate', first: 'open', change,
  steps: [{ state: 'warning', seconds: 3 }, { state: 'closing', seconds: 5 }, { state: 'shut', seconds: shut }, { state: 'open', seconds: 60 }],
});

const train = (id: string, track: string, piece: PieceId) => ({
  id, type: 'train', heading: 'same', t: 0, track, parkedAt: { piece, s: 0 }, speedKmh: 30, after: 'passPlayer',
});

/** One signal line at the end of the stem, then `turns` after it: `w` is a left turn, `n` straight on. */
export function turning(turns: ('w' | 'n')[], lamp: Lamp) {
  const path = ['town-l-stem', ...(turns.length > 1 ? ['town-l1-s-n', 'town-l1-n', 'town-l2-s-w', 'town-l2-w'] : [`town-l1-s-${turns[0]}`, `town-l1-${turns[0]}`])];
  return scene([], turns.length > 1 ? ['town-l1-box', 'town-l2-box'] : ['town-l1-box'], path.map((piece) => ({ piece })), {
    lines: [{ id: 'l1', at: at('town-l-stem', 76), kind: 'signal', clear: at(path[2]!, 1), lamp: lamp.id }],
    lamps: [lamp],
  }, [], []);
}

/** town.7: a crossing with a gate, then one without. */
export function railway() {
  const road = (s: number) => at('town-r-road', s);
  return scene(['town-r-track1', 'town-r-track2'], [], [{ piece: 'town-r-road' }], {
    start: { piece: 'town-r-road', s: 90, t: -1.1, kmh: 0 },
    restart: { piece: 'town-r-road', s: 95, t: -1.1, kmh: 0 },
    end: road(330),
    tracks: { one: [{ piece: 'town-r-track1' }], two: [{ piece: 'town-r-track2' }] },
    lines: [
      { id: 'gated', at: road(132), kind: 'gate', clear: road(146), lamp: 'gate' },
      { id: 'open', at: road(272), kind: 'rail', clear: road(286), check: 3 },
    ],
    lamps: [gate(road(100))],
  }, [train('train1', 'one', 'town-r-track1'), train('train2', 'two', 'town-r-track2')], [
    { when: { at: road(101) }, do: [{ send: 'train1', go: 'passPlayer' }] },
    { when: { at: road(255) }, do: [{ send: 'train2', go: 'passPlayer' }] },
  ]);
}
