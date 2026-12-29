/**
 * What stands beside a town road, as blockers a level can copy: compound walls
 * close to the edge and shop fronts set back behind a shoulder. `side` is that
 * of the piece, facing increasing `s`. All sizes are our own choice.
 */
import { write } from './townParts.ts';

export type Kind = 'walls' | 'shops';
/** `[piece, length, kind, shoulder]` */
export type Frontage = [piece: string, length: number, kind: Kind, shoulder?: number];

const SHOP = { wide: 9, gap: 4, height: 3.6 };
/** Metres behind the paved edge or the shoulder; the two sides differ. */
const BACK = { walls: [0.6, 0.9], shops: [1.6, 2.6] };
/** Left clear at each end, so that a corner stays open to the eye. */
const CLEAR = 2;

export function street(name: string, frontages: Frontage[], crossings?: { piece: string; s: number }[]): void {
  const blockers = frontages.flatMap(([piece, length, kind, shoulder = 0]) =>
    (['left', 'right'] as const).flatMap((side, i) => {
      const back = BACK[kind][i]! + shoulder;
      const end = length - CLEAR;
      const block = (from: number, to: number, n: number) => ({
        id: `${piece}-${side}${n}`, type: kind === 'walls' ? 'wall' : 'building', piece, from, to, side, back,
        height: kind === 'walls' ? 1.2 : SHOP.height,
      });
      if (kind === 'walls') return [block(CLEAR, end, 0)];
      const count = Math.floor((end - CLEAR + SHOP.gap) / (SHOP.wide + SHOP.gap));
      return Array.from({ length: count }, (_, n) => {
        const from = CLEAR + i * SHOP.gap + n * (SHOP.wide + SHOP.gap);
        return block(from, Math.min(end, from + SHOP.wide), n);
      });
    }),
  );
  write(`${name}-street`, { schema: 1, id: `${name}-street`, blockers, ...(crossings && { crossings }) });
}
