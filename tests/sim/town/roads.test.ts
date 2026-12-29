/** Every town road of tools/roads/town.ts joins up, keeps to the privacy check, and can be driven with path help. */
import { readdirSync, readFileSync } from 'node:fs';
import { ShapeUtils, Vector2 } from 'three';
import { describe, expect, test } from 'vitest';
import { scan } from '../../../tools/privacy/check.ts';
import { createPath, pointOnPath } from '../../../src/sim/path.ts';
import { createPaving, withBoxes } from '../../../src/sim/town/box.ts';
import type { Blocker, Box, Level, PieceId, PieceRef, Road, VehicleId } from '../../../src/sim/types.ts';
import { createSim } from '../../../src/sim/world.ts';
import { bareTown1, turner } from '../../drive/drivers/town.1.ts';
import { play } from '../../drive/drivers.ts';
import { config } from '../../drive/scene.ts';

const ROOT = new URL('../../../', import.meta.url);
const read = <T>(name: string): T => JSON.parse(readFileSync(new URL(`roads/${name}.json`, ROOT), 'utf8')) as T;
const names = readdirSync(new URL('roads', ROOT)).filter((f) => f.startsWith('town-')).map((f) => f.replace('.json', ''));
const of = (suffix: string) => names.filter((n) => n.endsWith(suffix));
const boxes = of('-box').map((n) => read<Box>(n));
const streets = of('-street').map((n) => read<{ blockers: Blocker[] }>(n));
const roads = withBoxes(
  Object.fromEntries(names.filter((n) => !/-(box|street)$/.test(n)).map((n) => [n, read<Road>(n)])),
  boxes,
);
const blockers = streets.flatMap((s) => s.blockers);

const ends = (id: PieceId) => {
  const { x, z } = roads[id]!;
  return [[x[0]!, z[0]!], [x.at(-1)!, z.at(-1)!]] as const;
};
const meet = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!) < 0.01;

/** The pieces in driving order, each turned round if it was laid the other way. */
function refs(pieces: PieceId[]): PieceRef[] {
  return pieces.map((piece, i) => {
    const [start, end] = ends(piece);
    const before = i ? ends(pieces[i - 1]!) : undefined;
    const rev = before
      ? !before.some((p) => meet(p, start))
      : pieces.length > 1 && ends(pieces[1]!).some((p) => meet(p, start));
    return { piece, ...(rev && !meet(start, end) && { rev }) };
  });
}

/** A station is counted in the direction driven. */
const along = ({ piece, rev = false }: PieceRef, metres: number) => ({ piece, rev, s: metres });

function drive(pieces: PieceId[], vehicle: VehicleId) {
  const path = refs(pieces);
  const line = createPath(roads, path);
  const used = new Set([...pieces, ...boxes.flatMap((b) => (b.turns.some((t) => pieces.includes(t)) ? [...b.arms, ...b.turns] : []))]);
  const [first, last] = [path[0]!, path.at(-1)!];
  const template = bareTown1().level;
  const level: Level = {
    ...template,
    roads: [...used],
    boxes: [],
    blockers: blockers.filter((b) => used.has(b.piece)),
    passes: [{
      ...template.passes[0]!,
      path,
      start: { ...along(first, 30), t: -1.1, kmh: 12 },
      restart: { ...along(first, 35), t: -1.1, kmh: 10 },
      end: along(last, Math.min(50, roads[last.piece]!.length - 10)),
    }],
  };
  const run = createSim(config({ levelId: 'town.1', pass: 'A', variant: 'nothing', vehicle }), level, roads);
  // The middle of the left half: of the road, or of the ring of a roundabout.
  const circling = line.pieces.filter((p) => /-(in|out|pass|link)-/.test(p.road.id));
  const contacts: string[] = [];
  play(
    run,
    turner((u) => (circling.some((p) => u >= p.start && u < p.start + p.road.length) ? -2.1 : -1.1)),
    240,
    (r) => contacts.push(...r.world.events.flatMap((e) => (e.type === 'contact' ? [e.with] : []))),
  );
  return { phase: run.world.phase, mistakes: run.world.mistakes.map((m) => `${m.text} at ${Math.round(run.progress.u)}`), contacts };
}

const clean = { phase: 'done', mistakes: [], contacts: [] };
const drives = (ways: [string, PieceId[]][]) => {
  describe.each(ways)('%s', (_, pieces) => {
    test.each(['small', 'larger'] as const)('%s car', (vehicle) => expect(drive(pieces, vehicle)).toEqual(clean));
  });
};

/** Every way through a crossroads, whichever arm it is entered by. */
const crossings = boxes.filter((b) => /^town-[xl]\d/.test(b.id)).flatMap((box) =>
  box.turns.map((turn): [string, PieceId[]] => {
    const arm = (point: readonly number[]) => box.arms.find((a) => ends(a).some((p) => meet(p, point)))!;
    const [start, end] = ends(turn);
    return [turn, [arm(start), turn, arm(end)]];
  }),
);

/** The way round from one arm to another: in, along the ring, out. */
function circle(from: number, to: number): PieceId[] {
  const arms = ['south', 'west', 'north', 'east'];
  const count = (to - from + 4) % 4 || 4;
  const ring = [`link-${arms[from]}`];
  for (let i = 1; i < count; i++) ring.push(`pass-${arms[(from + i) % 4]}`, `link-${arms[(from + i) % 4]}`);
  return [arms[from]!, `in-${arms[from]}`, ...ring, `out-${arms[to]}`, from === to ? `${arms[to]}-back` : arms[to]!]
    .map((n) => `town-o-${n}`);
}
const circles = [0, 1, 2, 3].flatMap((from) =>
  [0, 1, 2, 3]
    // Only the arm the levels come by has the second copy a U-turn needs.
    .filter((to) => from !== to || from === 0)
    .map((to): [string, PieceId[]] => [`roundabout ${from} to ${to}`, circle(from, to)]),
);

describe('crossroads and lights junctions', () => drives(crossings));
describe('roundabout', () => drives(circles));
describe('chains and streets, end to end', () =>
  drives([
    ['two crossings', ['town-x-stem', 'town-x1-s-n', 'town-x1-n', 'town-x2-s-n', 'town-x2-n']],
    ['three lights', [
      'town-l-stem', 'town-l1-s-n', 'town-l1-n', 'town-l2-s-e', 'town-l2-e', 'town-l3-s-n', 'town-l3-n',
    ]],
    ...['town-z-market', 'town-v-straight', 'town-n-road', 'town-r-road'].map((id): [string, PieceId[]] => [id, [id]]),
  ]));

test('each way through starts and ends where its arms do, heading the same way', () => {
  for (const [, pieces] of [...crossings, ...circles]) {
    const path = createPath(roads, refs(pieces));
    for (const piece of path.pieces.slice(1)) {
      const at = { x: 0, y: 0, z: 0, heading: 0 };
      const before = { ...pointOnPath(path, piece.start - 0.001, 0, at) };
      pointOnPath(path, piece.start + 0.001, 0, at);
      expect(Math.hypot(at.x - before.x, at.z - before.z), piece.road.id).toBeLessThan(0.01);
      expect(Math.cos(at.heading - before.heading), piece.road.id).toBeGreaterThan(0.999);
    }
  }
});

test('the island of the roundabout is not paved, and its floor fills the outline', () => {
  const paving = createPaving(createPath(roads, refs(circle(0, 2))));
  expect([paving.covers(0, 0), paving.covers(0, -7), paving.covers(0, -11)]).toEqual([false, false, true]);
  const { outline } = boxes.find((b) => b.id === 'town-o-box')!;
  const points = outline.map(([x, z]) => new Vector2(x, z));
  const floor = ShapeUtils.triangulateShape(points, []).reduce((sum, face) => {
    const [a, b, c] = face.map((i) => points[i]!);
    return sum + Math.abs(ShapeUtils.area([a!, b!, c!]));
  }, 0);
  expect(floor).toBeCloseTo(Math.abs(ShapeUtils.area(points)), 0);
});

test('the town roads pass the privacy check', () => {
  expect(scan(ROOT.pathname, []).filter((f) => f.file.startsWith('roads/town-'))).toEqual([]);
});
