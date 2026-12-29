/**
 * The practice hills: straight made-up roads for the clutch drills (flat, then
 * 1 in 10 up) and the parking slope (flat, 12 in 100 up, flat). Neither is a
 * real place.
 *
 *   node tools/roads/drill.ts
 */
import { writeFileSync } from 'node:fs';
import { round } from './townParts.ts';

const STEP = 0.5;
const HALF_WIDTH = 2.75;

interface Hill {
  id: string;
  length: number;
  grade: number;
  /** Flat for this far, then the grade eases in over `ease` metres. */
  flat: number;
  ease: number;
  /** Where it starts to ease out into the flat at the top. */
  crest?: number;
}

function height({ grade, flat, ease, crest }: Hill, at: number): number {
  const up = at - flat;
  if (up <= 0) return 0;
  const rise = up < ease ? (grade * up * up) / (2 * ease) : grade * (up - ease / 2);
  const over = crest === undefined ? 0 : at - crest;
  if (over <= 0) return rise;
  return rise - (over < ease ? (grade * over * over) / (2 * ease) : grade * (over - ease / 2));
}

function write(hill: Hill): void {
  const { id, length } = hill;
  const s = Array.from({ length: length / STEP + 1 }, (_, i) => i * STEP);
  const fill = (value: number): number[] => s.map(() => value);
  writeFileSync(
    `roads/${id}.json`,
    `${JSON.stringify({
      schema: 1, id, step: STEP, length,
      x: fill(0), z: s.map((v) => -v), y: s.map((v) => round(height(hill, v))), heading: fill(0), curvature: fill(0),
      left: fill(HALF_WIDTH), right: fill(HALF_WIDTH), stations: { original: s, smoothed: s }, crossfall: 0.02,
    })}\n`,
  );
}

write({ id: 'drill-hill', length: 120, grade: 0.1, flat: 12, ease: 8 });
write({ id: 'slope', length: 80, grade: 0.12, flat: 18, ease: 6, crest: 56 });
