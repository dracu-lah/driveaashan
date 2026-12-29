/**
 * `?ride=scooter`, `motorcycle`, `auto`, `bus` or `lorry`: a free ride on the warm-up's road.
 * `&brakes=split` gives each brake of a two-wheeler a pad, `&gears=manual` all
 * but the scooter their clutch and gears. The settings do the same.
 */
import type { RideId } from '../ui/index.ts';
import { RIDES } from '../ui/hud/controls.ts';
import { isHeavyRide, rideControls } from '../ui/index.ts';
import type { Scene } from './levelSession.ts';
import type { Level } from '../sim/types.ts';
import type { Settings } from './save.ts';

export function rideFrom(query: URLSearchParams, settings: Settings) {
  const vehicle = query.get('ride');
  const ride = RIDES.find((id) => id === vehicle);
  return ride ? bikeSetup(ride, query, settings) : null;
}

/** How this ride is driven: its gearbox, controls and brakes. */
export function bikeSetup(vehicle: RideId, query: URLSearchParams, settings: Settings) {
  const clutch = vehicle !== 'scooter' && (query.get('gears') === 'manual' || settings.gearbox === 'manual');
  /** One foot brake, which keys and pads treat as a car's. */
  const oneBrake = vehicle === 'auto' || isHeavyRide(vehicle);
  const splitBrakes = (): boolean => query.get('brakes') === 'split' || settings.splitBrakes;
  return {
    vehicle: vehicle satisfies RideId,
    gearbox: clutch ? ('manual' as const) : ('auto' as const),
    controls: rideControls(vehicle, clutch),
    splitBrakes: oneBrake ? () => false : splitBrakes,
    rider: (): 'linked' | 'split' | null => (oneBrake ? null : splitBrakes() ? 'split' : 'linked'),
  };
}

/** The warm-up without its box and lines. */
export function rideScene(warmup: Level, load?: string): Scene[] {
  const first = warmup.passes[0]!;
  const pass = { ...first, beats: [], variants: first.variants.map((v) => ({ ...v, load })) };
  const level: Level = { ...warmup, props: [], passes: [pass] };
  return [{ level, pass: pass.id, variants: pass.variants.map((v) => v.id) }];
}
