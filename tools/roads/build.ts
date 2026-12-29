/**
 * Cuts road pieces into local metres.
 *
 *   node tools/roads/build.ts P01 P05 runin-P05
 *   node tools/roads/build.ts P16 --source <file.geojson>
 *
 * Privacy: every piece starts at its own origin heading to -z, and at height 0,
 * so no position, bearing or altitude survives. Only the fields of `Road` are
 * written; nothing else from the source is read into the output.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { sideSign, stationAt } from '../../src/sim/road/lane.ts';
import type { PieceId, Point2, Road } from '../../src/sim/types.ts';
import { PROFILES, type BuildProfile, type RunIn } from './profiles.ts';
import { round } from './townParts.ts';

export const SPACING = 0.5;
export const SMOOTH = 5;
const CROSSFALL = 0.02;
const MAX_SHIFT = 2.5;
/** Percentage points of grade per metre. */
const MAX_GRADE_CHANGE = 2 / 20;
const STATION_SPACING = 1;
const EARTH_RADIUS = 6371008.8;

interface Source {
  features: { properties: { id: string }; geometry: { type: string; coordinates: [number, number][] } }[];
}

/** Metres east and south of the first point. */
function toLocal(coordinates: [number, number][]): Point2[] {
  const radians = Math.PI / 180;
  const [lon0, lat0] = coordinates[0];
  const east = EARTH_RADIUS * radians * Math.cos(lat0 * radians);
  return coordinates.map(([lon, lat]) => ({ x: (lon - lon0) * east, z: (lat0 - lat) * EARTH_RADIUS * radians }));
}

function lengths(points: Point2[]): number[] {
  const out = [0];
  for (let i = 1; i < points.length; i++) {
    out.push(out[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  }
  return out;
}

/** Evenly spaced points, close to `SPACING` apart, both ends kept. */
function resample(points: Point2[]): Point2[] {
  const at = lengths(points);
  const total = at[at.length - 1];
  const count = Math.round(total / SPACING);
  let j = 0;
  return Array.from({ length: count + 1 }, (_, i) => {
    const s = (total * i) / count;
    while (j < points.length - 2 && at[j + 1] < s) j++;
    const k = (s - at[j]) / (at[j + 1] - at[j]);
    return { x: points[j].x + (points[j + 1].x - points[j].x) * k, z: points[j].z + (points[j + 1].z - points[j].z) * k };
  });
}

/** Gaussian along the line with standard deviation `sigma`, ends reflected through themselves. */
function smooth(points: Point2[], sigma: number): Point2[] {
  const last = points.length - 1;
  const step = lengths(points)[last] / last;
  const reach = Math.min(last, Math.ceil((3 * sigma) / step));
  const at = (i: number): Point2 => {
    if (i >= 0 && i <= last) return points[i];
    const end = i < 0 ? points[0] : points[last];
    const mirror = points[i < 0 ? -i : 2 * last - i];
    return { x: 2 * end.x - mirror.x, z: 2 * end.z - mirror.z };
  };
  return points.map((_, i) => {
    let x = 0;
    let z = 0;
    let total = 0;
    for (let k = -reach; k <= reach; k++) {
      const weight = Math.exp(-0.5 * ((k * step) / sigma) ** 2);
      x += at(i + k).x * weight;
      z += at(i + k).z * weight;
      total += weight;
    }
    return { x: x / total, z: z / total };
  });
}

/** Direction at each point, without jumps of a whole turn. */
function headings(points: Point2[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    let heading = Math.atan2(b.x - a.x, a.z - b.z);
    if (i) heading += 2 * Math.PI * Math.round((out[i - 1] - heading) / (2 * Math.PI));
    out.push(heading);
  }
  return out;
}

function rotate(points: Point2[], angle: number): Point2[] {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return points.map(({ x, z }) => ({ x: x * cos - z * sin, z: x * sin + z * cos }));
}

/** Largest distance from a point of `from` to the line `to`. */
function shift(from: Point2[], to: Point2[]): number {
  let worst = 0;
  for (const p of from) {
    let near = Infinity;
    for (let i = 1; i < to.length; i++) {
      const dx = to[i].x - to[i - 1].x;
      const dz = to[i].z - to[i - 1].z;
      const k = Math.max(0, Math.min(1, ((p.x - to[i - 1].x) * dx + (p.z - to[i - 1].z) * dz) / (dx * dx + dz * dz)));
      near = Math.min(near, Math.hypot(p.x - to[i - 1].x - k * dx, p.z - to[i - 1].z - k * dz));
    }
    worst = Math.max(worst, near);
  }
  return worst;
}

/** Percent at original station `s`. */
function gradeAlong(grade: [number, number][], s: number): number {
  const next = grade.findIndex(([at]) => at >= s);
  if (next === 0) return grade[0][1];
  if (next < 0) return grade[grade.length - 1][1];
  const [s0, a] = grade[next - 1];
  const [s1, b] = grade[next];
  return a + ((b - a) * (s - s0)) / (s1 - s0);
}

function checkGrade(id: PieceId, grade: [number, number][]): void {
  for (let i = 1; i < grade.length; i++) {
    const rate = Math.abs(grade[i][1] - grade[i - 1][1]) / (grade[i][0] - grade[i - 1][0]);
    if (!(rate >= 0 && rate <= MAX_GRADE_CHANGE)) throw new Error(`${id}: grade changes too fast at point ${i}`);
  }
}

/** Writes the fields of `Road` for a line already in its final frame. */
function road(
  id: PieceId,
  points: Point2[],
  width: (u: number) => number,
  stations: { original: number[]; smoothed: number[] },
  y: (u: number) => number,
): Road {
  const length = lengths(points)[points.length - 1];
  const step = length / (points.length - 1);
  const heading = headings(points);
  const curvature = heading.map((_, i) => {
    const a = Math.max(0, i - 1);
    const b = Math.min(heading.length - 1, i + 1);
    return (heading[b] - heading[a]) / ((b - a) * step);
  });
  return {
    schema: 1,
    id,
    step: round(step),
    length: round(length),
    x: points.map((p) => round(p.x)),
    z: points.map((p) => round(p.z)),
    y: points.map((_, i) => round(y(i * step))),
    heading: heading.map(round),
    curvature: curvature.map(round),
    left: points.map((_, i) => round(width(i * step) / 2)),
    right: points.map((_, i) => round(width(i * step) / 2)),
    stations: { original: stations.original.map(round), smoothed: stations.smoothed.map(round) },
    crossfall: CROSSFALL,
  };
}

/** Every `STATION_SPACING` metres or so, and both ends. */
function thin(original: number[], smoothed: number[]): { original: number[]; smoothed: number[] } {
  const every = Math.round(STATION_SPACING / SPACING);
  const keep = (_: number, i: number) => i % every === 0 || i === original.length - 1;
  return { original: original.filter(keep), smoothed: smoothed.filter(keep) };
}

export function buildPiece(id: PieceId, coordinates: [number, number][], profile: BuildProfile): Road {
  checkGrade(id, profile.grade);
  const line = resample(toLocal(coordinates));
  const smoothed = smooth(line, profile.smooth ?? SMOOTH);
  const bearing = headings(smoothed)[0];
  const raw = rotate(line, -bearing);
  const turned = rotate(smoothed, -bearing);
  const along = lengths(turned);
  const total = lengths(raw)[raw.length - 1];
  const original = raw.map((_, i) => (total * i) / (raw.length - 1));
  const points = resample(turned);

  const moved = shift(raw, points);
  if (moved > MAX_SHIFT) throw new Error(`${id}: smoothing moved the line ${moved.toFixed(1)} m`);

  // Height is the grade integrated along the smoothed line, from 0.
  const step = lengths(points)[points.length - 1] / (points.length - 1);
  let j = 0;
  const station = (u: number) => {
    while (j < along.length - 2 && along[j + 1] < u) j++;
    return original[j] + ((original[j + 1] - original[j]) * (u - along[j])) / (along[j + 1] - along[j]);
  };
  const heights = [0];
  for (let i = 1; i < points.length; i++) {
    heights.push(heights[i - 1] + (gradeAlong(profile.grade, station((i - 0.5) * step)) / 100) * step);
  }

  const out = road(id, points, () => profile.width, thin(original, along), (u) => heights[Math.round(u / step)]);
  const radius = 1 / Math.max(...out.curvature.map(Math.abs));
  if (radius < profile.width / 2 + 3) throw new Error(`${id}: radius ${radius.toFixed(1)} m is too tight`);
  if (profile.humps) out.humps = profile.humps;
  if (profile.quiet) out.quiet = profile.quiet;
  if (profile.landmarks) out.landmarks = profile.landmarks;
  if (profile.keepClear) out.keepClear = profile.keepClear;
  for (const part of profile.shoulder ?? []) {
    const key = sideSign(out, part.side, part.from, part.to) > 0 ? 'shoulderRight' : 'shoulderLeft';
    const widths = (out[key] ??= out.x.map(() => 0));
    for (let i = 0; i < widths.length; i++) {
      const s = stationAt(out, i * step);
      if (s >= part.from && s <= part.to) widths[i] = part.width;
    }
  }
  return out;
}

export function buildRunIn(id: PieceId, runIn: RunIn, next: Road, grade: [number, number][], width: number): Road {
  const count = Math.round(runIn.length / SPACING);
  const points = Array.from({ length: count + 1 }, (_, i) => ({
    x: next.x[0],
    z: next.z[0] + runIn.length * (1 - i / count),
  }));
  const { length, from = { width, grade: grade[0][1] } } = runIn;
  const end = grade[0][1];
  checkGrade(id, [[0, from.grade], [length, end]]);
  // The grade changes evenly, so the height is its integral back from the joint.
  const slopeOver = (u: number) => (end * (length - u) - ((end - from.grade) * (length - u) ** 2) / (2 * length)) / 100;
  const ends = [0, length];
  return road(
    id,
    points,
    (u) => from.width + ((width - from.width) * u) / length,
    { original: ends, smoothed: ends },
    (u) => next.y[0] - slopeOver(u),
  );
}

export function build(id: PieceId, source: string): Road {
  const profile = PROFILES[id];
  if (!profile) throw new Error(`${id}: no profile, add one to tools/roads/profiles.ts`);
  if ('before' in profile) {
    const next = PROFILES[profile.before] as BuildProfile;
    return buildRunIn(id, profile, build(profile.before, source), next.grade, next.width);
  }
  const data = JSON.parse(readFileSync(source, 'utf8')) as Source;
  const feature = data.features.find((f) => f.properties.id === (profile.source ?? id));
  if (feature?.geometry.type !== 'LineString') throw new Error(`${id}: no single line for this piece in the source`);
  return buildPiece(id, feature.geometry.coordinates, profile);
}

if (import.meta.main) {
  const root = resolve(import.meta.dirname, '../..');
  const args = process.argv.slice(2);
  const flag = args.indexOf('--source');
  const source = flag < 0 ? join(root, 'map-source/road-pieces.geojson') : resolve(args.splice(flag, 2)[1]);
  if (!args.length) throw new Error('usage: node tools/roads/build.ts <piece id>... [--source file]');
  mkdirSync(join(root, 'roads'), { recursive: true });
  for (const id of args) {
    const out = build(id, source);
    writeFileSync(join(root, 'roads', `${id}.json`), `${JSON.stringify(out)}\n`);
    const radius = 1 / Math.max(...out.curvature.map(Math.abs));
    console.log(`${id}: ${out.length} m, tightest radius ${radius > 1000 ? 'straight' : `${radius.toFixed(1)} m`}`);
  }
}
