/**
 * The practice yards beside P02. For the two-wheeler a lane of cones, our own
 * figure of 8 and a stop box; for the auto a wider 8. Every size is ours and not
 * verified: it is no test ground's. Writes each floor to roads/ and the line to
 * ride into its level.
 *
 *   node tools/roads/yard-8.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';

type Point = [s: number, t: number];

interface Yard {
  id: string;
  level: string;
  /** The line's way in, `s` along P02 and `t` right of its centre. */
  start: number;
  middle: number;
  /** Where the two rings of the 8 touch, and the radius of each. */
  cross: number;
  radius: number;
  exit: number;
  /** Half the width of the painted lane. */
  lane: number;
  floor: [from: number, to: number, far: number];
  weave?: { from: number; to: number; width: number; length: number };
  stopBox?: Point[];
}

const YARDS: Yard[] = [
  {
    id: 'yard-8', level: '2w.2', start: 232, middle: -13, cross: 266, radius: 4, exit: 286, lane: 1, floor: [228, 296, -24],
    weave: { from: 236, to: 254, width: 0.9, length: 9 },
    stopBox: [[248, -3.7], [253, -3.7], [253, -6], [248, -6], [248, -3.7]],
  },
  { id: 'yard-8-auto', level: 'auto.4', start: 352, middle: -16, cross: 386, radius: 5, exit: 406, lane: 1.5, floor: [348, 412, -29] },
];

const round = (x: number): number => Math.round(x * 100) / 100;
const point = (s: number, t: number): Point => [round(s), round(t)];

const straight = (from: number, to: number, t: (s: number) => number): Point[] =>
  Array.from({ length: Math.ceil(to - from) + 1 }, (_, i) => Math.min(to, from + i)).map((s) => point(s, t(s)));

function build(yard: Yard): void {
  const { middle, cross, lane, weave } = yard;
  const inside = (s: number): number =>
    !weave || s < weave.from || s > weave.to ? middle : middle + weave.width * Math.sin(((s - weave.from) / weave.length) * 2 * Math.PI);

  /** One full ring from the crossing, first to the right (`side` 1) or left (-1). */
  const ring = (side: 1 | -1, radius: number, steps = 32): Point[] =>
    Array.from({ length: steps + 1 }, (_, i) => {
      const turn = (i / steps) * 2 * Math.PI;
      return point(cross + radius * Math.sin(turn), middle + side * (yard.radius - radius * Math.cos(turn)));
    });

  const course: Point[] = [
    ...straight(yard.start, cross, inside), ...ring(1, yard.radius).slice(1), ...ring(-1, yard.radius).slice(1),
    ...straight(cross, yard.exit, () => middle).slice(1),
  ];

  /** True inside the painted lane of the ring on `side`: no line is drawn across it. */
  const onRing = ([s, t]: Point, side: 1 | -1): boolean => Math.abs(Math.hypot(s - cross, t - middle - side * yard.radius) - yard.radius) < lane - 0.05;

  /** The runs of `points` that lie on no other lane. */
  const clear = (points: Point[], others: (1 | -1)[]): Point[][] => {
    const runs: Point[][] = [[]];
    for (const p of points) {
      if (others.some((side) => onRing(p, side))) runs.push([]);
      else runs.at(-1)!.push(p);
    }
    return runs.filter((run) => run.length > 1);
  };

  const edges = [-lane, lane].flatMap((off) => [
    ...clear(straight(yard.start, cross, (s) => inside(s) + off), [1, -1]),
    ...clear(straight(cross, yard.exit, () => middle + off), [1, -1]),
    ...clear(ring(1, yard.radius + off, 48), [-1]),
    ...clear(ring(-1, yard.radius + off, 48), [1]),
  ]);

  /** Cones at both edges of the weaving lane. */
  const cones = weave && straight(weave.from, weave.to, inside)
    .filter((_, i) => i % 3 === 0)
    .flatMap(([s, t]) => [point(s, t - lane - 0.2), point(s, t + lane + 0.2)]);

  const [from, to, far] = yard.floor;
  writeFileSync(
    `roads/${yard.id}.json`,
    `${JSON.stringify({
      schema: 1, id: yard.id, piece: 'P02',
      floor: [[from, 'left'], [to, 'left'], [to, far], [from, far]],
      bays: [],
      lines: [...edges.map((points) => ({ kind: 'paint', points })), ...(yard.stopBox ? [{ kind: 'stop', points: yard.stopBox }] : [])],
      cones,
    })}\n`,
  );

  const file = `content/levels/${yard.level}.json`;
  const level = readFileSync(file, 'utf8');
  writeFileSync(file, level.replace(/"course":\[[^\n]*\]/g, `"course":${JSON.stringify(course)}`));
}

YARDS.forEach(build);
