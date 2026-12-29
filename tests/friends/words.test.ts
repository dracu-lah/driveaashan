import { describe, expect, it } from 'vitest';
import lines from '../../content/text/ml/friends.json' with { type: 'json' };

describe('Malayalam lines with a name', () => {
  it('give the name no case ending', () => {
    for (const [key, { text }] of Object.entries(lines)) expect(text, key).not.toMatch(/\{names?\}(?:-|\p{Script=Malayalam})/u);
  });
});
