import { readFileSync } from 'node:fs';
import type { SideRoad, YardLayout } from '../../../src/sim/road/junction.ts';
import type { Road } from '../../../src/sim/types.ts';

export const read = <T>(path: string): T => JSON.parse(readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8')) as T;

export const p03 = read<Road>('roads/P03.json');
export const p11 = read<Road>('roads/P11.json');
export const yard = read<YardLayout>('roads/yard.json');
export const side = read<SideRoad>('roads/P03-junction.json');
