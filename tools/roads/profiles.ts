/**
 * Hand-set values for each piece the game uses. None are measured. Stations are
 * original ones. A new piece needs an entry here before it can be built.
 */
import type { Blocker, PieceId, PieceProfile, Road } from '../../src/sim/types.ts';

export interface BuildProfile extends PieceProfile, Pick<Road, 'quiet' | 'landmarks' | 'keepClear'> {
  /** Blockers that belong to the piece, for level files to copy. */
  blockers?: Blocker[];
  /** Line to cut from the source, when it is not the piece id. */
  source?: PieceId;
}

/** An invented straight that ends where `before` starts, with its grade. */
export interface RunIn {
  before: PieceId;
  length: number;
  /** Width and grade, in percent, at the start. Absent means those of `before`. */
  from?: { width: number; grade: number };
}

export const PROFILES: Record<PieceId, BuildProfile | RunIn> = {
  P01: { width: 5.5, grade: [[0, 0]] },
  P02: { width: 7, grade: [[0, 0]] },
  // Level 1.2. The humps are invented; 0.1 m high and 3.6 m long is a guess.
  P03: { width: 5.5, grade: [[0, 2.8]], humps: [{ s: 90, length: 3.6, height: 0.1 }] },
  // The same road for the run back: humps 55, 80 and 145 m from the far end (169.974 m).
  'P03-b': {
    source: 'P03',
    width: 5.5,
    grade: [[0, 2.8]],
    humps: [
      { s: 21.374, length: 3.6, height: 0.1 },
      { s: 86.374, length: 3.6, height: 0.1 },
      { s: 111.374, length: 3.6, height: 0.1 },
    ],
  },
  P04: {
    width: 3.8,
    grade: [[0, 1.4]],
    // Passing places.
    shoulder: [
      { side: 'left', from: 60, to: 78, width: 2.2, surface: 'firm' },
      { side: 'right', from: 190, to: 208, width: 2.2, surface: 'firm' },
      { side: 'left', from: 318, to: 336, width: 2.2, surface: 'firm' },
    ],
  },
  P05: {
    width: 3.8,
    grade: [[0, -4], [40, -6], [150, -6], [232, -3]],
    shoulder: [{ side: 'bendOutside', from: 45, to: 125, width: 1.4, surface: 'firm' }],
    blockers: [{ id: 'bank', type: 'bank', piece: 'P05', from: 50, to: 135, side: 'bendInside', back: 2, height: 2.6 }],
  },
  P11: { width: 5.5, grade: [[0, 0.9]] },
  P16: {
    width: 7,
    grade: [[0, 0]],
    quiet: { from: 110, to: 260 },
    // Inside of the bend before the bus stop.
    keepClear: { from: 250, to: 360, side: 'right', back: 12 },
    landmarks: [
      { kind: 'transformerStop', s: 60, unconfirmed: true },
      { kind: 'masjid', s: 170, to: 200, unconfirmed: true },
      { kind: 'teaStall', s: 215, unconfirmed: true },
      { kind: 'busStop', s: 330, unconfirmed: true },
    ],
  },
  'runin-P05': { before: 'P05', length: 100 },
  // Level 1.2: from the end of P03 driven backwards to P16.
  'join-1.2': { before: 'P16', length: 80, from: { width: 5.5, grade: -2.8 } },
};
