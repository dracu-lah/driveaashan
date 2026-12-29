/**
 * A number for the parts of a card that change the task. Two runs
 * are compared only when their numbers agree. Texts, cameras and hints are not
 * in it, so a new wording spoils no link.
 */
import type { Level, PieceId, Road, Vehicle } from '../sim/types.ts';

/** Raise when the same way would be counted differently. */
const SCORING_VERSION = 1;
/** Raise when the same seed would give a different scene. */
const SEED_VERSION = 1;

/** The same text for the same data, whatever order its keys were written in. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v,
  );
}

/** 32-bit FNV-1a. */
function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  return hash;
}

export function cardFingerprint(level: Level, passId: string, roads: Record<PieceId, Road>, vehicle: Vehicle): number {
  const pass = level.passes.find((p) => p.id === passId);
  if (!pass) throw new Error(`No pass ${passId}`);
  const { length, width, wheelbase, frontOverhang, rearOverhang, trackFront, trackRear, tyreWidth, rearTyreWidth, deltaLock, corner } =
    vehicle;
  return fnv1a(
    canonical({
      roads: level.roads.map((id) => {
        const { x, z, left, right } = roads[id];
        return { id, x, z, left, right };
      }),
      objects: { blockers: level.blockers, props: level.props.filter((p) => !p.passes || p.passes.includes(passId)) },
      start: { path: pass.path, pose: pass.start },
      bay: level.rules.flatMap((r) => (r.type === 'notInBay' && (!r.passes || r.passes.includes(passId)) ? [r.bay] : [])),
      variants: pass.variants,
      vehicle: { length, width, wheelbase, frontOverhang, rearOverhang, trackFront, trackRear, tyreWidth, rearTyreWidth, deltaLock, corner },
      scoring: SCORING_VERSION,
      seed: SEED_VERSION,
    }),
  );
}
