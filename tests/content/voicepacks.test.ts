import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { checkCast, checkPack, checkPacks } from '../../tools/content/voicepacks.ts';

const line = {
  event: 'wait',
  file: 'demo-wait-1.ogg',
  maxSeconds: 3,
  restMinutes: 20,
  ml: 'കൊള്ളാം.',
  meaning: 'Nice.',
  en: 'Nice.',
  approved: false,
};
const pack = (change: object) => ({ id: 'demo', name: 'Demo', who: 'A demo.', sound: 'Flat.', lines: [{ ...line, ...change }] });

describe('voice packs', () => {
  it('has no problems in the shipped packs', () => {
    expect(checkPacks()).toEqual([]);
  });

  it('has every drafted cast line unapproved', () => {
    expect(checkCast(JSON.parse(readFileSync('content/voicepacks/cast/lines.json', 'utf8')))).toEqual([]);
  });

  it('finds a missing field', () => {
    expect(checkPack('demo', pack({ meaning: undefined }))).toEqual(['demo line 1: no meaning']);
  });

  it('finds a line too long for its time', () => {
    expect(checkPack('demo', pack({ en: 'one two three four five six seven eight', maxSeconds: 2 }))).toEqual([
      'demo line 1: en is too long for 2 s',
    ]);
  });

  it('finds a file name used twice', () => {
    const files = new Set<string>();
    checkPack('demo', pack({}), files);
    expect(checkPack('demo', pack({}), files)).toEqual(['demo line 1: demo-wait-1.ogg is used twice']);
  });
});
