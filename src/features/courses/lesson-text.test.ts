import { describe, expect, it } from 'vitest';
import { cleanArabic, speakable, tokenize, wordEnd } from './lesson-text';

describe('lesson text', () => {
  it('strips Markdown into readable text and keeps words intact', () => {
    expect(speakable('## Inertia\n\nObjects **resist** change.\n\n- a *push*\n- see [docs](https://x.y)\n\n| a | b |\n|---|---|\n| 1 | 2 |')).toBe(
      'Inertia\n\nObjects resist change.\n\n• a push\n• see docs\n\na b\n\n1 2',
    );
    expect(speakable('snake_case and 2*3 stay')).toBe('snake_case and 2*3 stay');
    expect(speakable('القصور **الذاتي**')).toBe('القصور الذاتي');
  });

  it('tokenizes with offsets that rebuild the text', () => {
    const t = tokenize('a  bc\nd');
    expect(t.map((x) => x.text).join('')).toBe('a  bc\nd');
    expect(t.find((x) => x.text === 'bc')?.start).toBe(3);
  });

  it('covers the spoken word from a character offset', () => {
    expect(wordEnd('Hello there', 0)).toBe(5);
    expect(wordEnd('Hello there', 6)).toBe(11);
    expect(wordEnd('Hello there', 11)).toBe(11);
  });

  it('marks the current word when the offset is at that word’s start', () => {
    const tokens = tokenize('Hello there');
    const atStart = tokens.findLastIndex((tk) => !tk.space && tk.start <= 0);
    const atSecond = tokens.findLastIndex((tk) => !tk.space && tk.start <= 6);
    expect(tokens[atStart]?.text).toBe('Hello');
    expect(tokens[atSecond]?.text).toBe('there');
  });
});

describe('cleanArabic', () => {
  it('removes characters that make Arabic voices misread words, keeping tashkeel', () => {
    expect(cleanArabic('هل لاحظـــت أن جسمک یندفع\u200c للأمام 🚗؟')).toBe('هل لاحظت أن جسمك يندفع للأمام ؟');
    expect(cleanArabic('القَصُورُ الذَّاتِيُّ')).toBe('القَصُورُ الذَّاتِيُّ');
  });
});
