/** A scene of a shipped level by id, with any vehicle and gearbox, ready to drive. */
import { readFileSync } from 'node:fs';
import { withBoxes } from '../../src/sim/town/box.ts';
import type { Box, DriveInput, Level, PieceId, Road, SceneConfig } from '../../src/sim/types.ts';
import { createSim, type Sim } from '../../src/sim/world.ts';

const read = <T>(path: string): T => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')) as T;

const levels = new Map<string, { level: Level; roads: Record<PieceId, Road> }>();

/** Read once for each test file. */
export function loadLevel(id: string): { level: Level; roads: Record<PieceId, Road> } {
  let found = levels.get(id);
  if (!found) {
    const level = read<Level>(`content/levels/${id}.json`);
    const roads = Object.fromEntries(level.roads.map((piece) => [piece, read<Road>(`roads/${piece}.json`)]));
    const boxes = (level.boxes ?? []).map((name) => read<Box>(`roads/${name}.json`));
    levels.set(id, (found = { level, roads: withBoxes(roads, boxes) }));
  }
  return found;
}

export const { level, roads } = loadLevel('1.4');

export function config(part: Partial<SceneConfig> = {}): SceneConfig {
  return {
    levelId: level.id, pass: 'C', variant: 'nothing', seed: 1, vehicle: 'small', gearbox: 'auto',
    pathHelp: 'full', assisted: false, ...part,
  };
}

export function sim(part: Partial<SceneConfig> = {}, from?: Level): Sim {
  const scene = config(part);
  const loaded = loadLevel(scene.levelId);
  return createSim(scene, from ?? loaded.level, loaded.roads);
}

export function input(part: Partial<DriveInput> = {}): DriveInput {
  return {
    steer: 0, throttle: 0, brake: 0, frontBrake: 0, clutch: 0, handbrake: false, gear: null, look: null,
    horn: false, indicator: null, holdSpeed: false, door: null, ...part,
  };
}
