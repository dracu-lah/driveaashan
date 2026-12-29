/**
 * Chains built pieces into the one frame a level leg needs: a straight connector
 * from the end of one piece, then a moved copy of the next one (level 1.6).
 *
 *   node tools/roads/join.ts
 *
 * Reads only built pieces in `roads/`, so it needs no source map. Every piece
 * stays in local metres.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { PieceId, Road } from '../../src/sim/types.ts';
import { buildRunIn } from './build.ts';
import { round, write } from './townParts.ts';

/** Metres of connector, and between the legs. */
const LENGTH = 70;
const APART = 3000;

const root = resolve(import.meta.dirname, '../..');
const save = (road: Road): void => write(road.id, road);
const read = (id: PieceId): Road => JSON.parse(readFileSync(join(root, 'roads', `${id}.json`), 'utf8')) as Road;

/** Percent at the first or last metres of a piece. */
function endGrade(road: Road, end: 'start' | 'end'): number {
  const [a, b] = end === 'start' ? [0, 2] : [road.y.length - 3, road.y.length - 1];
  return Math.round(((road.y[b] - road.y[a]) / ((b - a) * road.step)) * 1000) / 10;
}

const width = (road: Road, i: number) => road.left[i] + road.right[i];

/** An invented straight that ends where `next` starts, coming from a road like `from`. */
function connector(id: PieceId, from: Road, next: Road): Road {
  const last = from.x.length - 1;
  const start = { width: width(from, last), grade: endGrade(from, 'end') };
  return buildRunIn(id, { before: next.id, length: LENGTH, from: start }, next, [[0, endGrade(next, 'start')]], width(next, 0));
}

/** Turns and moves `road` so that the first point of `anchor` lands on the end of `onto`. */
function place(road: Road, anchor: Road, onto: Road): Road {
  const last = onto.x.length - 1;
  const turn = onto.heading[last] - anchor.heading[0];
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const dx = (i: number) => road.x[i] - anchor.x[0];
  const dz = (i: number) => road.z[i] - anchor.z[0];
  return {
    ...road,
    x: road.x.map((_, i) => round(onto.x[last] + dx(i) * cos - dz(i) * sin)),
    z: road.z.map((_, i) => round(onto.z[last] + dx(i) * sin + dz(i) * cos)),
    y: road.y.map((y) => round(onto.y[last] + y - anchor.y[0])),
    heading: road.heading.map((h) => round(h + turn)),
  };
}

/** A connector after `from`, then `next` renamed `id`, both in the frame of `from`. */
function chain(from: Road, link: PieceId, next: Road, id: PieceId): Road {
  const straight = connector(link, from, next);
  const placed = place(straight, straight, from);
  save(placed);
  const moved = { ...place(next, straight, from), id };
  // The made-up hump is left out: a variant cannot take it away.
  delete moved.humps;
  save(moved);
  return moved;
}

/** Each leg has its own part of the plane, so no two legs' pieces lie on each other. */
function far(road: Road, east: number): Road {
  return { ...road, x: road.x.map((x) => round(x + east)) };
}

// Leg 1: P01, P03, P16.
const p03 = chain(read('P01'), 'join-1.6-a', read('P03'), 'join-1.6-P03');
chain(p03, 'join-1.6-b', read('P16'), 'join-1.6-P16');

// Leg 2: a run into a copy of P04.
const p04 = { ...far(read('P04'), -APART), id: 'join-1.6-P04' };
save(p04);
save(connector('join-1.6-c', read('P16'), p04));

// Leg 3: a run into a copy of P05, then P11.
const p05 = { ...far(read('P05'), APART), id: 'join-1.6-P05' };
save(p05);
save(connector('join-1.6-d', p04, p05));
chain(p05, 'join-1.6-e', read('P11'), 'join-1.6-P11');
