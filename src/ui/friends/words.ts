/** What several friend screens say and show. */
import type { I18n } from '../../app/i18n.ts';
import type { CardFacts, CardId } from '../../friends/cards.ts';
import { CARD_IDS } from '../../friends/cards.ts';
import { worldPose, type PathPoint } from '../../friends/path.ts';
import { decides, compare, type Score } from '../../friends/score.ts';
import type { VehicleId } from '../../sim/types.ts';
import { frontReach } from '../../sim/vehicle/shape.ts';
import { VEHICLES } from '../../sim/vehicle/index.ts';
import type { PlanView } from './Plan.tsx';
import type { SheetView } from './Sheet.tsx';

export const t = (i18n: I18n, key: string, params?: Record<string, string | number>): string => i18n.t(`friends.t_${key}`, params);

export const cardName = (i18n: I18n, card: string): string => t(i18n, `card_${card}`);

export function cardPicks(i18n: I18n, pick: (card: CardId) => void, chosen?: CardId): NonNullable<SheetView['picks']> {
  return CARD_IDS.map((card) => ({
    label: cardName(i18n, card),
    pressed: chosen === undefined ? undefined : card === chosen,
    onPress: () => pick(card),
  }));
}

export function planView(i18n: I18n, card: CardId, facts: CardFacts, ways: { name?: string; points: PathPoint[] }[], vehicle?: VehicleId, still = false): PlanView {
  const car = vehicle ? VEHICLES[vehicle] : undefined;
  return {
    cars: car && { width: car.width, front: frontReach(car), back: car.rearOverhang, still },
    label: cardName(i18n, card),
    bay: facts.bay,
    solids: facts.ground.objects.map((o) => o.points),
    ways: ways.map((way) => ({ name: way.name, points: way.points.map((p) => worldPose(p, facts.ground.start)) })),
  };
}

/** Four rows, one column a player. */
export function table(i18n: I18n, names: string[], scores: Score[]): NonNullable<SheetView['table']> {
  const row = (key: string, value: (s: Score) => number): string[] => [t(i18n, key), ...scores.map((s) => String(value(s)))];
  const rows = [
    row('touches', (s) => s.touches),
    row('looks', (s) => s.looks),
    row('corrections', (s) => s.corrections),
    row('distance', (s) => s.distance * 10),
  ];
  if (scores.some((s) => s.unfinished)) rows[3] = [t(i18n, 'distance'), ...scores.map((s) => (s.unfinished ? t(i18n, 'not_finished') : String(s.distance * 10)))];
  return { head: ['', ...names], rows };
}

/** Who took more care of two, and what set them apart. */
export function winner(i18n: I18n, names: [string, string], a: Score, b: Score): string {
  const by = decides(a, b);
  return by ? t(i18n, `by_${by}`, { name: names[compare(a, b) < 0 ? 0 : 1] }) : t(i18n, 'draw');
}
