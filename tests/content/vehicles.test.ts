/** A new ride in the game shows on the site by itself, so it needs words and a picture. */
import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { COMING, DRIVABLE } from '../../site/vehicles.ts';
import { siteLines } from '../../tools/site/text.ts';

it('has words and a picture for every vehicle the site names', () => {
  const words = siteLines();
  for (const id of [...DRIVABLE, ...COMING]) {
    expect(words.en[`home.${id}`], id).toBeDefined();
    expect(words.ml[`home.${id}`], id).toBeDefined();
  }
  for (const id of DRIVABLE) expect(existsSync(`site/media/model-${id === 'car' ? 'player' : id}.webp`), id).toBe(true);
});
