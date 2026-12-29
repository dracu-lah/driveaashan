/** The files the about screens are filled from, the voice settings and the coach's first mode. */
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { defaultData } from '../../src/app/save.ts';
import { coachMode, coachSetting } from '../../src/ui/gearCoach/model.ts';
import { copyright, credits, LICENCE_TEXTS, section } from '../../src/ui/settings/aboutFiles.ts';
import { hasRecordings } from '../../tools/audio/recordings.ts';

const file = (path: string) => readFileSync(path, 'utf8');

describe('about screens', () => {
  it('credit every file that is not CC0', () => {
    const shown = credits(file('ASSET-LICENSES.csv'));
    const asked = file('ASSET-LICENSES.csv')
      .split('\n')
      .filter((row) => /,(CC BY|OFL)/.test(row) && !row.includes(',Licence text,'));
    expect(asked.length).toBeGreaterThan(5);
    for (const row of asked) {
      expect(shown.some((line) => row.includes(line.replaceAll('"', '""'))), row).toBe(true);
    }
    expect(shown.filter((line) => line.includes('CC0'))).toEqual([]);
    expect(new Set(shown).size).toBe(shown.length);
  });

  it('show the map and height notices', () => {
    const lines = section(file('NOTICE.md'), 'Map and height data').join('\n');
    expect(lines).toContain('© OpenStreetMap contributors');
    expect(lines).toContain('https://www.openstreetmap.org/copyright');
    expect(lines).toContain('produced using Copernicus WorldDEM-30');
    expect(lines).not.toContain('## ');
    expect(copyright(file('NOTICE.md'))).toContain('Copyright (C) 2026');
  });

  it('offer every licence text there is', () => {
    for (const name of readdirSync('LICENSES')) expect(LICENCE_TEXTS).toContain(`licences/LICENSES/${name}`);
  });
});

it('the voice settings follow the recordings', () => {
  const folder = mkdtempSync(join(tmpdir(), 'vd-voice-'));
  expect(hasRecordings(join(folder, 'none'))).toBe(false);
  expect(hasRecordings(folder)).toBe(false);
  mkdirSync(join(folder, 'en'));
  writeFileSync(join(folder, 'en', 'look.mp3'), '');
  expect(hasRecordings(folder)).toBe(true);
  rmSync(folder, { recursive: true });
});

it('the gear coach starts off in an automatic car, on in a manual one and on two wheels', () => {
  const settings = defaultData().settings;
  expect(coachSetting(settings)).toBe('off');
  expect(coachSetting({ ...settings, gearbox: 'manual' })).toBe('learning');
  expect(coachSetting({ ...settings, vehicle: 'scooter' })).toBe('learning');
  expect(coachSetting({ ...settings, gearCoach: 'always' })).toBe('always');
  expect(coachMode('unset', true)).toBe('learning');
});
