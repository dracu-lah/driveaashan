/**
 * The inputs of a careful driver for every pass of a level, recorded in Node.
 * The sim is deterministic, so the game in the browser drives the same way when
 * it is fed them.
 */
import { drivers } from '../../../tools/demos/drivers.ts';
import type { DriveInput, PathHelp } from '../../../src/sim/types.ts';

export interface Recorded {
  /** The player's starting setting, `off` only where the script cannot drive with it. */
  pathHelp: PathHelp;
  inputs: DriveInput[];
}

export async function record(levelId: string, at = 0, gearbox: 'auto' | 'manual' = 'auto'): Promise<Recorded[]> {
  const tool = await drivers();
  try {
    const passes: { id: string; variants: { id: string }[] }[] = tool.levels(levelId).level.passes;
    return passes.map(({ id: pass, variants }) => {
      const variant = variants[Math.min(at, variants.length - 1)]!.id;
      let fault = '';
      for (const pathHelp of ['full', 'off'] as const) {
        const drive = tool.drive(levelId, pass, variant, 'small', gearbox, 0, pathHelp);
        fault = drive.fault;
        if (!fault) return { pathHelp, inputs: drive.inputs };
      }
      throw new Error(`${levelId} ${pass} ${variant}: ${fault}`);
    });
  } finally {
    await tool.close();
  }
}
