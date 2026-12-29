/** Road pieces, as the files in `roads/` hold them. */
import type { PieceId } from './base.ts';
import type { BlockerType } from './level.ts';

/** Built road piece, `roads/<id>.json`. All arrays have the same length. */
export interface Road {
  schema: 1;
  id: PieceId;
  /** Distance between points along the smoothed line. */
  step: number;
  /** Smoothed length. */
  length: number;
  /** Local metres. No real coordinates. */
  x: number[];
  z: number[];
  /** Height of the centre line. */
  y: number[];
  heading: number[];
  /** 1/m. */
  curvature: number[];
  /** Paved width left and right of centre, facing increasing `s`. Positive. */
  left: number[];
  right: number[];
  /** Firm shoulder beyond the paved edge. Absent means none. */
  shoulderLeft?: number[];
  shoulderRight?: number[];
  /** Original station to smoothed station, both increasing. */
  stations: { original: number[]; smoothed: number[] };
  /** Fraction, 0.02 is 2 percent. */
  crossfall: number;
  humps?: Hump[];
  potholes?: Pothole[];
  /** No hazard, hint, mistake or restart here. Original stations. */
  quiet?: { from: number; to: number };
  landmarks?: Landmark[];
  keepClear?: KeepClear;
  /** The way through a junction: not drawn, its box paves the ground. */
  turn?: boolean;
  /** Set at load on a turn piece, from the box file of its junction. */
  junction?: Junction;
}

/** The paved middle of a junction as its file holds it. Points are `[x, z]` in the frame of its pieces. */
export interface Box {
  schema: 1;
  id: string;
  arms: PieceId[];
  turns: PieceId[];
  /** One closed outline of the paved floor. */
  outline: [x: number, z: number][];
  /** Runs of the outline that have a painted edge. */
  edges: [x: number, z: number][][];
  /** Tall planting on an island: a circle, solid to sight and to the car. */
  planting?: { x: number; z: number; radius: number; height: number };
}

export interface Junction extends Pick<Box, 'id' | 'outline' | 'edges' | 'planting'> {
  arms: Road[];
}

/** Nothing solid may stand within `back` metres of this edge, or sight is lost. */
interface KeepClear {
  from: number;
  to: number;
  side: 'left' | 'right';
  back: number;
}

/** A place beside the road, at an original station. */
export interface Landmark {
  kind: 'transformerStop' | 'masjid' | 'teaStall' | 'busStop';
  s: number;
  /** End station, for one that takes up a stretch. */
  to?: number;
  /** Shape, colour and side are not yet confirmed against the real place. */
  unconfirmed?: boolean;
}

/** `h(s) = height * sin^2(pi (s - s0) / length)`, `s` original. */
export interface Hump {
  s: number;
  length: number;
  height: number;
}

/** A broken patch across part of the road. `s` is its near end, `t` its middle, both original. */
export interface Pothole {
  s: number;
  t: number;
  length: number;
  width: number;
  /** Filled with rain water, which hides how deep it is. */
  water?: boolean;
}

export interface PieceRef {
  piece: PieceId;
  rev?: boolean;
}

export interface Station extends PieceRef {
  s: number;
}

export interface RoadPose extends Station {
  t: number;
}

export interface Pose extends RoadPose {
  kmh: number;
  /** Degrees right of the road heading. */
  angle?: number;
  /** A restart point that counts only once the vehicle has stood there. */
  onceStood?: boolean;
}

export interface Point2 {
  x: number;
  z: number;
}

/**
 * Solid outline in local metres, built from a level's blockers when it loads.
 * Sight, contact and drawing all read the same outline.
 */
export interface Outline {
  id: string;
  type: BlockerType;
  points: Point2[];
  bottom: number;
  top: number;
}
