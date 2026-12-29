/** After a Double Stop the instructor leaves ten minutes of play before the next one. Kept for this visit only. */
export const REST_SECONDS = 600;

export function createStopRest() {
  let left = 0;
  return {
    /** Call for every step played. */
    step(dt: number): void {
      left = Math.max(0, left - dt);
    },
    used(): void {
      left = REST_SECONDS;
    },
    get resting(): boolean {
      return left > 0;
    },
  };
}

export type StopRest = ReturnType<typeof createStopRest>;
