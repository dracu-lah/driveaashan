/** The scenes of the busy road on town roads, in every vehicle that drives it. */
import { busyFairness } from './busy.ts';

for (const vehicle of ['small', 'larger', 'scooter', 'motorcycle', 'auto'] as const) busyFairness(vehicle, ['zebra', 'sideRoad', 'amber']);
