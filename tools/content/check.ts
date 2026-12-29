/**
 * Level file checks. The build runs them (vite.config.ts). For one level:
 *
 *   node tools/content/check.ts 1.4        (or a path; nothing means all levels)
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import * as v from 'valibot';
import { withBoxes } from '../../src/sim/town/box.ts';
import type { Box, Level, PieceId, Road, TextKey } from '../../src/sim/types.ts';
import { checkText, readTexts } from '../text/check.ts';
import { checkPass, checkPlaces } from './positions.ts';
import { checkRefs, type Report } from './refs.ts';
import { LevelSchema } from './schema.ts';
import { checkSpot } from './spot.ts';

const LEVELS = 'content/levels';

/** Every text key of a level, with the field that asks for it. */
function textKeys(level: Level): Map<TextKey, string> {
  const used = new Map<TextKey, string>([[level.title, 'title'], [level.errand, 'errand']]);
  level.passes.forEach((pass, p) => {
    pass.ground?.hints?.forEach((hint, h) => used.set(hint, `passes[${p}].ground.hints[${h}]`));
    pass.beats.forEach((beat, b) =>
      beat.do.forEach((action, a) => {
        if ('hint' in action) used.set(action.hint, `passes[${p}].beats[${b}].do[${a}].hint`);
      }),
    );
  });
  level.rules.forEach((rule, i) => {
    used.set(rule.text, `rules[${i}].text`);
    if ('ifHorn' in rule && rule.ifHorn) used.set(rule.ifHorn, `rules[${i}].ifHorn`);
    if ('elseText' in rule && rule.elseText) used.set(rule.elseText, `rules[${i}].elseText`);
    if ('rearText' in rule && rule.rearText) used.set(rule.rearText, `rules[${i}].rearText`);
    if ('sideText' in rule && rule.sideText) used.set(rule.sideText, `rules[${i}].sideText`);
  });
  return used;
}

function checkTexts(level: Level, report: Report): void {
  const used = textKeys(level);
  const { texts, problems } = readTexts();
  for (const problem of problems) report('text', problem);
  for (const lines of Object.values(texts)) {
    for (const key of Object.keys(lines)) if (!used.has(key)) delete lines[key];
  }
  for (const problem of checkText(texts, { used: used.keys() })) {
    const key = /^(?:(?:en|ml) )?([^:]+)/.exec(problem)![1];
    report(used.get(key)!, `${problem} (content/text/<lang>/)`);
  }
}

function readRoads(ids: PieceId[], report: Report): Record<PieceId, Road> {
  const roads: Record<PieceId, Road> = {};
  const built = readdirSync('roads').map((name) => basename(name, '.json'));
  ids.forEach((id, i) => {
    if (built.includes(id)) roads[id] = JSON.parse(readFileSync(join('roads', `${id}.json`), 'utf8')) as Road;
    else report(`roads[${i}]`, `no built road "${id}"; allowed: ${built.join(', ')}`);
  });
  return roads;
}

/** Each junction box of the level names arms and turns among the level's roads. */
function readBoxes(level: Level, report: Report): Box[] {
  return (level.boxes ?? []).flatMap((name, i) => {
    const file = join('roads', `${name}.json`);
    if (!existsSync(file)) {
      report(`boxes[${i}]`, `no junction box "${name}"`);
      return [];
    }
    const box = JSON.parse(readFileSync(file, 'utf8')) as Box;
    const missing = [...box.arms, ...box.turns].filter((piece) => !level.roads.includes(piece));
    for (const piece of missing) report(`boxes[${i}]`, `${name} needs ${piece} among the roads`);
    return missing.length ? [] : [box];
  });
}

/** One message per problem, as `file: field: what is wrong`. `data` is the parsed file. */
export function checkLevel(file: string, data: unknown): string[] {
  const problems = new Set<string>();
  const report: Report = (field, problem) => problems.add(`${file}: ${field}: ${problem}`);
  const shape = v.safeParse(LevelSchema, data);
  if (!shape.success) {
    for (const issue of shape.issues) report(v.getDotPath(issue) ?? '(file)', issue.message);
    return [...problems];
  }
  const level = data as Level;
  if (level.id !== basename(file, '.json')) report('id', `must be the file name, "${basename(file, '.json')}"`);
  checkRefs(level, report);
  checkTexts(level, report);
  const roads = readRoads(level.roads, report);
  if (Object.keys(roads).length === level.roads.length) {
    const paved = withBoxes(roads, readBoxes(level, report));
    checkPlaces(level, paved, report);
    level.passes.forEach((_, i) => checkPass(level, paved, i, report));
  }
  return [...problems];
}

/** `names` are level ids or file paths; none means every level. */
export function checkLevels(names: string[] = []): string[] {
  const files = names.length
    ? names.map((name) => (name.endsWith('.json') ? name : join(LEVELS, `${name}.json`)))
    : readdirSync(LEVELS).filter((name) => name.endsWith('.json')).map((name) => join(LEVELS, name));
  return files.flatMap((file) => {
    let data: unknown;
    try {
      data = JSON.parse(readFileSync(file, 'utf8'));
    } catch (error) {
      return [`${file}: ${(error as Error).message}`];
    }
    return checkLevel(file, data);
  });
}

if (import.meta.main) {
  const names = process.argv.slice(2);
  const problems = [...checkLevels(names), ...(names.length ? [] : checkSpot())];
  for (const problem of problems) console.error(problem);
  console.log(problems.length ? `${problems.length} level problems` : 'levels ok');
  process.exitCode = problems.length ? 1 : 0;
}
