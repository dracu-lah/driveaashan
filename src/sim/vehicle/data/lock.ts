/** Road-wheel lock that puts the outer front wheel on the turning radius. `trackFront` 0 is one front wheel. */
export function lockFor(radius: number, wheelbase: number, trackFront: number): number {
  return Math.atan(wheelbase / (Math.sqrt(radius ** 2 - wheelbase ** 2) - trackFront / 2));
}

export function radians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}
