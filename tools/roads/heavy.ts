/**
 * Two made-up roads for the bus and lorry levels: two tight left
 * bends, and a long hill. Neither is a real place; every size is our choice.
 *
 *   node tools/roads/heavy.ts
 */
import { writeFileSync } from 'node:fs';
import { round } from './townParts.ts';

const STEP = 0.5;
const HALF_WIDTH = 3;

/** `curve` is 1/radius at `at` metres, rightward positive; `grade` rises positive. */
function write(id: string, length: number, curve: (at: number) => number, grade: (at: number) => number): void {
  const x = [0];
  const y = [0];
  const z = [0];
  const heading = [0];
  for (let i = 1; i <= length / STEP; i++) {
    const at = (i - 0.5) * STEP;
    const turned = heading[i - 1]! + curve(at) * STEP;
    const mid = (heading[i - 1]! + turned) / 2;
    heading.push(turned);
    x.push(x[i - 1]! + Math.sin(mid) * STEP);
    z.push(z[i - 1]! - Math.cos(mid) * STEP);
    y.push(y[i - 1]! + grade(at) * STEP);
  }
  const fill = (value: number): number[] => x.map(() => value);
  const stations = x.map((_, i) => i * STEP);
  writeFileSync(
    `roads/${id}.json`,
    `${JSON.stringify({
      schema: 1, id, step: STEP, length, x: x.map(round), z: z.map(round), y: y.map(round), heading: heading.map(round),
      curvature: x.map((_, i) => round(curve(i * STEP))), stations: { original: stations, smoothed: stations }, crossfall: 0.02,
      left: fill(HALF_WIDTH), right: fill(HALF_WIDTH),
    })}\n`,
  );
}

const RADIUS = 14;
const QUARTER = (RADIUS * Math.PI) / 2;
/** Where each bend begins. */
const BENDS = [{ from: 60, turn: -1 }, { from: 160, turn: -1 }];
write(
  'heavy-bend', 240,
  (at) => (BENDS.find((b) => at >= b.from && at < b.from + QUARTER)?.turn ?? 0) / RADIUS,
  () => 0,
);

/** 6 percent down from 80 m to 380 m, eased in and out over 20 m. */
write('heavy-hill', 440, () => 0, (at) => -0.06 * Math.max(0, Math.min(1, (at - 70) / 20, (390 - at) / 20)));
