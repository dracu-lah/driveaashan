import { describe, expect, it } from 'vitest';
import { AUTO, CHAPTER, isOpen, largerOpen, neededFor, nextAfter, nextStop, PARKING, partsShown, routeOf, TWO_WHEELER } from '../../src/app/progress.ts';

const stars = (...ids: string[]) => ({ stars: Object.fromEntries(ids.map((id) => [id, 1])), opened: false, comeBack: [] as string[] });

describe('the route', () => {
  it('opens one stop after the other', () => {
    expect(nextStop(stars())).toBe('1.1');
    expect(isOpen(stars(), '1.2')).toBe(false);
    expect(isOpen(stars('1.1'), '1.2')).toBe(true);
    expect(nextStop(stars('1.1'))).toBe('1.2');
  });

  it('goes back to the first stop after a later one was driven first', () => {
    expect(nextStop(stars('1.4'))).toBe('1.1');
    expect(isOpen(stars('1.4'), '1.4')).toBe(true);
    expect(isOpen(stars('1.4'), '1.5')).toBe(true);
  });

  it('opens the last stop only when all others are finished', () => {
    expect(isOpen(stars('1.5'), '1.6')).toBe(false);
    expect(isOpen(stars(...CHAPTER.slice(0, -1)), '1.6')).toBe(true);
  });

  it('lets a learner open everything', () => {
    const all = { stars: {}, opened: true, comeBack: [] };
    expect(CHAPTER.every((id) => isOpen(all, id))).toBe(true);
    expect(partsShown(all)).toEqual({ basic: true, busy: true, parking: true });
    expect(largerOpen(all)).toBe(true);
  });

  it('shows the parts at their time', () => {
    expect(partsShown(stars('1.4'))).toEqual({ basic: false, busy: false, parking: true });
    expect(partsShown(stars('1.1'))).toEqual({ basic: true, busy: false, parking: true });
    expect(partsShown(stars('1.1', '1.4')).busy).toBe(true);
  });

  it('gives the auto its own route', () => {
    expect(routeOf('auto')).toEqual(['auto.1', 'auto.2', 'auto.3', 'auto.4', 'auto.5', 'auto.6', 'auto.7']);
    expect(nextStop(stars('1.1'), AUTO)).toBe('auto.1');
    expect(isOpen(stars('auto.1'), 'auto.2')).toBe(true);
    expect(nextAfter(stars(...AUTO), 'auto.4')).toBeUndefined();
  });

  it('gives a two-wheeler its own route', () => {
    expect(routeOf('scooter')).toEqual(['2w.1', '2w.2', '2w.3']);
    expect(nextStop(stars('1.1'), TWO_WHEELER)).toBe('2w.1');
    expect(isOpen(stars(), '2w.2')).toBe(false);
    expect(isOpen(stars('2w.1'), '2w.2')).toBe(true);
    expect(nextAfter(stars(...TWO_WHEELER), '2w.3')).toBeUndefined();
  });

  it('leads on to the first open level without a star, inside its group', () => {
    expect(nextAfter(stars('1.1'), '1.1')).toBe('1.2');
    // The next number first, and an earlier one only when nothing later is open.
    expect(nextAfter(stars('1.4'), '1.4')).toBe('1.5');
    expect(nextAfter(stars(...CHAPTER.slice(1)), CHAPTER.at(-1)!)).toBe('1.1');
    expect(nextAfter(stars(...CHAPTER), CHAPTER.at(-1)!)).toBeUndefined();
    expect(nextAfter(stars(PARKING[0]!), PARKING[0]!)).toBe(PARKING[1]);
  });

  it('names the stop to finish first, for the last one the first of those still open', () => {
    expect(neededFor(stars(), '1.3')).toBe('1.2');
    expect(neededFor(stars('1.4', '1.5'), '1.6')).toBe('1.1');
    expect(neededFor(stars('1.1'), '1.6')).toBe('1.2');
    expect(neededFor(stars(...CHAPTER.slice(0, -1)), '1.6')).toBeUndefined();
  });

  it('counts "Come back later" as far as opening goes, and still offers that level', () => {
    const marked = { ...stars('1.1', '1.2', '1.4', '1.5'), comeBack: ['1.3'] };
    expect(isOpen(marked, '1.6')).toBe(true);
    expect(isOpen(marked, '1.4')).toBe(true);
    expect(nextStop(marked)).toBe('1.3');
  });
});
