/** A left and a right turn through one T-junction, with full path help and with none, and what cutting a corner gets. */
import { describe, expect, test } from 'vitest';
import type { PathHelp, VehicleId } from '../../../src/sim/types.ts';
import { bareTown1, keptLeft, through, turner, type Line } from '../drivers/town.1.ts';
import { play } from '../drivers.ts';
import { sim } from '../scene.ts';

function drive(pass: 'A' | 'B', vehicle: VehicleId, pathHelp: PathHelp, line: Line) {
  const run = sim({ levelId: 'town.1', pass, variant: 'nothing', vehicle, pathHelp }, bareTown1().level);
  const contacts: string[] = [];
  play(run, turner(line), 60, ({ world }) => contacts.push(...world.events.flatMap((e) => (e.type === 'contact' ? [e.with] : []))));
  return { phase: run.world.phase, texts: run.world.mistakes.map((m) => m.text), contacts, player: run.world.player };
}

describe.each(['full', 'off'] as const)('path help %s', (pathHelp) => {
  test.each(['small', 'larger'] as const)('%s car turns left onto the western arm and right onto the eastern', (vehicle) => {
    for (const [pass, side] of [['A', -1], ['B', 1]] as const) {
      const { phase, texts, contacts, player } = drive(pass, vehicle, pathHelp, keptLeft);
      expect({ phase, texts, contacts }).toEqual({ phase: 'done', texts: [], contacts: [] });
      expect(player.x * side).toBeGreaterThan(35);
      expect(Math.abs(player.z)).toBeLessThan(1.5);
    }
  });

  test('cutting the right corner is caught', () => {
    expect(drive('B', 'small', pathHelp, through(1.2, 76, 98)).texts).toContain('road.keep_left');
  });

  test('cutting the left corner over the kerb is caught', () => {
    const { phase, texts } = drive('A', 'small', pathHelp, through(-3, 78, 92));
    expect({ phase, texts }).toEqual({ phase: 'rewind', texts: ['town.kerb'] });
  });
});
