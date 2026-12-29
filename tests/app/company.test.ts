import { describe, expect, it } from 'vitest';
import { createCompany, type Company } from '../../src/app/company.ts';
import { createI18n } from '../../src/app/i18n.ts';
import type { ScoldingStrength } from '../../src/app/stopScene.ts';

function company(chosen: Company, strength: ScoldingStrength = 'normal') {
  let minutes = 0;
  return {
    ...createCompany({ chosen: () => chosen, strength: () => strength, clock: () => minutes }),
    pass: (more: number) => void (minutes += more),
  };
}

describe('the character who rides along', () => {
  it('says nothing when nobody was chosen', () => {
    expect(company('none').say('stars')).toBeUndefined();
  });

  it('speaks the chosen pack in the language on screen', () => {
    const line = company('ammavan').say('park')!;
    const i18n = createI18n('en');
    expect(i18n.t(line.who)).toBe('Ammavan');
    expect(i18n.t(line.text)).toBe('Straighter than me in my wedding photo.');
    i18n.lang = 'ml';
    expect(i18n.line(line.text)).toMatchObject({ mark: 'unconfirmed', approved: false });
  });

  it('jokes about no slip when gentle', () => {
    const gentle = company('commentator', 'gentle');
    expect([gentle.say('slip'), gentle.say('stall')]).toEqual([undefined, undefined]);
    expect(gentle.say('wait')).toBeDefined();
  });

  it('rests each line before it comes again', () => {
    const riding = company('ammavan');
    const first = riding.say('park')!.text;
    const others = [riding.say('park'), riding.say('park'), riding.say('park')].map((line) => line!.text);
    expect(new Set([first, ...others]).size).toBe(4);
    expect(riding.say('park')).toBeUndefined();
    riding.pass(30);
    expect(riding.say('park')!.text).toBe(first);
  });

  it('keeps quiet about a drive with a would-have-hit', () => {
    expect(company('ammavan').afterDrive(1, [{ color: 'red' }])).toBeUndefined();
    expect(company('ammavan').afterDrive(2, [])!.text).toBe('pack.ammavan-stars-4');
  });
});
