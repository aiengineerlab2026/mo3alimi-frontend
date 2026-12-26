import { describe, expect, it } from 'vitest';
import { passwordScore } from './password-score';

describe('passwordScore', () => {
  it('rates empty, short, long and mixed passwords', () => {
    expect(passwordScore('')).toBe(0);
    expect(passwordScore('abc')).toBe(1);
    expect(passwordScore('alllowercaseletters')).toBe(3);
    expect(passwordScore('Mixed-Case-Phrase-2026')).toBe(4);
  });
});
