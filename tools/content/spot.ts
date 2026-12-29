/** Checks `content/spot/clips.json`: its shape, and that each clip names a recorded drive and lines that exist. */
import { existsSync, readFileSync } from 'node:fs';
import * as v from 'valibot';
import { ROUND, type Clip } from '../../src/sim/spot.ts';
import { readTexts } from '../text/check.ts';

const FILE = 'content/spot/clips.json';
/** Shortest and longest clip, steps of 1/60 s. */
const SHORT = 15 * 60;
const LONG = 25 * 60;
/** A clip runs this long before anything may be tapped. */
const SETTLE = 120;

const step = v.pipe(v.number(), v.integer(), v.minValue(0));
const DangerSchema = v.strictObject({ actor: v.string(), from: step, to: step, line: v.string() });
const ClipSchema = v.strictObject({
  id: v.string(), level: v.string(), pass: v.string(), variant: v.string(),
  start: step, end: step, dangers: v.pipe(v.array(DangerSchema), v.maxLength(2)),
});
const FileSchema = v.strictObject({ clips: v.array(ClipSchema) });

const read = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));

export function checkSpot(data: unknown = read(FILE)): string[] {
  const shape = v.safeParse(FileSchema, data);
  if (!shape.success) return shape.issues.map((i) => `${FILE}: ${v.getDotPath(i) ?? '(file)'}: ${i.message}`);
  const problems: string[] = [];
  const { texts } = readTexts();
  const clips: Clip[] = shape.output.clips;
  const ids = new Set<string>();
  for (const clip of clips) {
    const report = (problem: string): void => void problems.push(`${FILE}: ${clip.id}: ${problem}`);
    if (ids.has(clip.id)) report('the id is used twice');
    ids.add(clip.id);
    const length = clip.end - clip.start;
    if (length < SHORT || length > LONG) report('a clip is 15 to 25 seconds');
    const demos = `content/demos/${clip.level}.json`;
    const key = `${clip.level}/${clip.pass}/${clip.variant}/small`;
    const demo = existsSync(demos) ? (read(demos) as Record<string, { frames: [number][] }>)[key] : undefined;
    if (!demo) report(`no recorded drive ${key}`);
    else if (demo.frames.reduce((sum, [steps]) => sum + steps, 0) < clip.end) report('the recorded drive ends before the clip');
    const level = read(`content/levels/${clip.level}.json`) as { passes: { id: string; variants: { id: string; actors?: { id: string }[] }[] }[] };
    const actors = level.passes.find((p) => p.id === clip.pass)?.variants.find((x) => x.id === clip.variant)?.actors ?? [];
    for (const danger of clip.dangers) {
      if (!actors.some((a) => a.id === danger.actor)) report(`no road user ${danger.actor}`);
      if (danger.from < clip.start + SETTLE || danger.to <= danger.from || danger.to > clip.end) report(`${danger.actor}: the window is outside the clip`);
      for (const lang of ['en', 'ml'] as const) if (!texts[lang][danger.line]) report(`${lang} ${danger.line}: missing`);
    }
  }
  // A round takes one quiet clip, two of two dangers and seven of one.
  const count = (dangers: number) => clips.filter((c) => c.dangers.length === dangers).length;
  if (count(0) < 1 || count(2) < 2 || count(1) < ROUND - 3) problems.push(`${FILE}: clips: too few for a round`);
  return problems;
}
