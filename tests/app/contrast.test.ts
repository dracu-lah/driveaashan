/** Outdoor contrast, computed from the tokens the screens use. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/ui/tokens.css', 'utf8');
type Rgb = number[];

const hex = (value: string): Rgb => [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16));
const token = (name: string): Rgb => hex(css.match(new RegExp(`--${name}: (#[0-9a-f]{6})`))![1]!);

function luminance(colour: Rgb): number {
  const [r, g, b] = colour.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function ratio(a: Rgb, b: Rgb): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light! + 0.05) / (dark! + 0.05);
}

/** The HUD panel over a pure white scene, the worst case. */
function panelOverWhite(): Rgb {
  const [, r, g, b, a] = css.match(/--panel: rgb\((\d+) (\d+) (\d+) \/ (\d+)%\)/)!.map(Number);
  return [r!, g!, b!].map((v) => (v * a! + 255 * (100 - a!)) / 100);
}

const white = [255, 255, 255];

describe('contrast', () => {
  it('HUD text is 7:1 or more on its panel', () => {
    expect(ratio(token('paper'), panelOverWhite())).toBeGreaterThanOrEqual(7);
    expect(ratio(token('paper'), token('teal-deep'))).toBeGreaterThanOrEqual(7);
  });

  it('menu text is 4.5:1 or more, main text 7:1', () => {
    expect(ratio(token('ink'), token('paper'))).toBeGreaterThanOrEqual(7);
    expect(ratio(token('ink'), token('action'))).toBeGreaterThanOrEqual(7);
    expect(ratio(token('muted'), token('paper'))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(token('teal'), token('paper'))).toBeGreaterThanOrEqual(4.5);
    for (const surface of ['sand', 'quiet', 'mint']) expect(ratio(token('ink'), token(surface)), surface).toBeGreaterThanOrEqual(7);
    for (const fill of ['teal', 'law', 'stop']) expect(ratio(white, token(fill)), fill).toBeGreaterThanOrEqual(4.5);
  });

  it('outlines and control edges are 3:1 or more', () => {
    expect(ratio(token('ink'), token('paper'))).toBeGreaterThanOrEqual(3);
    expect(ratio(token('paper'), panelOverWhite())).toBeGreaterThanOrEqual(3);
    expect(ratio(token('action'), token('ink'))).toBeGreaterThanOrEqual(3);
  });
});
