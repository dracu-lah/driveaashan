import { describe, expect, it } from 'vitest';
import ml from '../../content/text/ml/common.json';
import { rideControls } from '../../src/ui/hud/controls.ts';

describe('the words on the look and mirror buttons', () => {
  it('say what the button does, not only a side', () => {
    for (const [keys, does] of [[['left_mirror', 'inside_mirror', 'right_mirror'], 'കണ്ണാടി'], [['look_left', 'look_right'], 'നോക്കൂ']] as const) {
      for (const key of keys) expect(ml[`hud.word_${key}`].text).toContain(does);
    }
  });
});

describe('the door button', () => {
  it('is a bus button: a lorry carries no passengers', () => {
    expect(rideControls('bus', false)).toContain('door');
    expect(rideControls('lorry', false)).not.toContain('door');
  });
});
