/** The speed at which the front wheels first passed each place that a beat asks about. */
import type { Beat, Station } from './types.ts';

export interface Crossings {
  reset(axleU: number): void;
  /** `axleU` is the front axle along the path. */
  step(axleU: number, speed: number): void;
  /** km/h, or NaN. */
  at(station: Station): number;
}

export function createCrossings(beats: Beat[], uAt: (station: Station) => number): Crossings {
  const places = beats.flatMap(({ when }) => ('crossed' in when ? [{ station: when.crossed, u: uAt(when.crossed), kmh: NaN }] : []));
  let last = 0;
  return {
    reset(axleU) {
      last = axleU;
      for (const place of places) place.kmh = NaN;
    },
    step(axleU, speed) {
      for (const place of places) if (last < place.u && axleU >= place.u) place.kmh = Math.abs(speed) * 3.6;
      last = axleU;
    },
    at(station) {
      for (const place of places) if (place.station === station) return place.kmh;
      return NaN;
    },
  };
}
