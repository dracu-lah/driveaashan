/**
 * Levels from data alone: a level file and the road pieces it names. The files
 * are checked by tools/content at build time, so nothing is checked here.
 */
import { withBoxes } from '../sim/town/box.ts';
import type { Box, Level, PieceId, Road } from '../sim/types.ts';

const levelFiles = import.meta.glob<Level>('../../content/levels/*.json', { import: 'default' });
const roadFiles = import.meta.glob<Road>('../../roads/*.json', { import: 'default' });

export interface LoadedLevel {
  level: Level;
  roads: Record<PieceId, Road>;
}

function read<T>(files: Record<string, () => Promise<T>>, path: string): Promise<T> {
  const load = files[path];
  if (!load) return Promise.reject(new Error(`No file ${path.replaceAll('../', '')}`));
  return load();
}

/** The levels of the list, in order: the two-wheeler's, then the car chapter's, the auto's, the bus's, the lorry's, the parking ground's and the town's, each by number. */
export const LEVEL_IDS = Object.keys(levelFiles)
  .map((path) => /\/(\d+\.\d+|2w\.\d+|auto\.\d+|bus\.\d+|lorry\.\d+|park\.\d+|town\.\d+)\.json$/.exec(path)?.[1])
  .filter((id) => id !== undefined)
  .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));

export const isParking = (id: string): boolean => id.startsWith('park.');

/** "Next" goes on within one chapter only. */
export const chapterOf = (id: string): string => (isParking(id) ? 'park' : id.startsWith('2w.') ? '2w' : (/^(auto|bus|lorry|town)\./.exec(id)?.[1] ?? 'car'));

/** An address may name any level file, on the map or not. */
export const hasLevel = (id: string): boolean => `../../content/levels/${id}.json` in levelFiles;

export async function loadLevel(id: string): Promise<LoadedLevel> {
  const level = await read(levelFiles, `../../content/levels/${id}.json`);
  const roads = await Promise.all(level.roads.map(async (piece) => [piece, await read(roadFiles, `../../roads/${piece}.json`)]));
  // Box files lie with the road files.
  const boxes = await Promise.all((level.boxes ?? []).map(async (name) => (await read(roadFiles, `../../roads/${name}.json`)) as unknown as Box));
  return { level, roads: withBoxes(Object.fromEntries(roads), boxes) };
}

/** Every variant of every pass, in file order. */
export function scenesOf(level: Level): { level: Level; pass: string; variant: string }[] {
  return level.passes.flatMap((pass) => pass.variants.map((variant) => ({ level, pass: pass.id, variant: variant.id })));
}
