/**
 * Shared types for the simulation and everything that reads it.
 *
 * Units: metres, seconds, radians, m/s, unless a name says otherwise
 * (`kmh` in level files). Axes: `y` up, `x` east, `z` south. Heading 0 points
 * to -z (north). Heading, steering, curvature and `t` are positive to the right.
 * A position is the middle of the rear axle.
 *
 * `s` is the original station on a named road piece. With `rev`, it is measured
 * from the far end. `t` is metres right of centre in the driving direction.
 */

export type * from './types/base.ts';
export type * from './types/input.ts';
export type * from './types/road.ts';
export type * from './types/level.ts';
export type * from './types/rules.ts';
export type * from './types/vehicle.ts';
export type * from './types/state.ts';
export type * from './types/events.ts';
