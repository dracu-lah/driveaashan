/**
 * Every teaching level under the careless driver: some part of it must not
 * finish. The drills and clutch practice, the horn practice and the busy road
 * are practice and are not in the table. One file for each chapter, side by side.
 */
import { readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { loadLevel } from '../scene.ts';
import { carelessly } from './driver.ts';

const PRACTICE = /^(clutch-|drill|busy|1\.3-practice)/;

export const teaching = readdirSync(new URL('../../../content/levels/', import.meta.url))
  .map((file) => file.replace('.json', ''))
  .filter((id) => !PRACTICE.test(id));

export function careless(chapter: RegExp): void {
  describe('holding Go and never braking', () => {
    test.each(teaching.filter((id) => chapter.test(id)))('%s is not finished', (id) => {
      expect(loadLevel(id).level.passes.every((pass) => carelessly(id, pass.id).finished)).toBe(false);
    }, 120_000);
  });
}
