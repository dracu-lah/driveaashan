/**
 * Levels with their roads. Only what the drive on screen needs is fetched before
 * the first picture; the rest follows it, and the service worker keeps it all.
 */
import { bendScenes, type Scene } from './levelSession.ts';
import { LEVEL_IDS, loadLevel, type LoadedLevel } from './loader.ts';

/** A two-wheeler's free ride is on this level's road. */
export const WARMUP = 'warmup';
/** The first drive that leads into a level. */
const FIRST_DRIVE: Record<string, string> = { '1.1': WARMUP };
/** The level that waits behind the start screen at the first visit. */
export const BEHIND = '1.1';
/** The busy road, one of the four parts. */
export const BUSY = 'busy';

/** Filled by `need`. */
export const levels = new Map<string, LoadedLevel & { scenes: Scene[] }>();
const asked = new Map<string, Promise<void>>();

async function fetchLevel(id: string): Promise<void> {
  const [first, own] = await Promise.all([FIRST_DRIVE[id] ? loadLevel(FIRST_DRIVE[id]) : undefined, loadLevel(id)]);
  levels.set(id, { level: own.level, scenes: bendScenes(first?.level, own.level), roads: { ...first?.roads, ...own.roads } });
}

export function need(id: string): Promise<void> {
  let wait = asked.get(id);
  if (!wait) {
    wait = fetchLevel(id).catch((error: unknown) => {
      // A later tap tries again.
      asked.delete(id);
      throw error;
    });
    asked.set(id, wait);
  }
  return wait;
}

/** What the route map and its parts need, code included. */
export async function needMap() {
  const [map, quiz] = await Promise.all([
    import('../ui/map/index.tsx'),
    import('./quizData.ts'),
    ...[...LEVEL_IDS, WARMUP, BUSY].map(need),
  ]);
  return { showRouteMap: map.showRouteMap, friends: quiz.quizAvailable() };
}
