import { describe, expect, it } from 'vitest';
import { partClip } from './lesson-notes';

describe('partClip', () => {
  it('keeps the full formatted body and skips duplicating the title', () => {
    expect(
      partClip({
        title: 'Summary of the RAG Pipeline',
        content: '### What We Covered\n\n- Retrieve\n- Augment\n- Generate',
        question: 'Why retrieve first?',
        options: [{ text: 'Context' }, { text: 'Guess' }],
        hint: 'Start from the query.',
        objectives: ['Name the three steps'],
      }),
    ).toEqual({
      kind: 'part',
      title: 'Summary of the RAG Pipeline',
      text: '### What We Covered\n\n- Retrieve\n- Augment\n- Generate\n\nWhy retrieve first?\n\nA. Context\nB. Guess\n\nStart from the query.\n\n- Name the three steps',
    });
  });

  it('does not put answer keys in the clip', () => {
    expect(partClip({ title: 'Inertia', content: 'Bodies keep moving.' }).text).toBe('Bodies keep moving.');
    expect(partClip({ title: 'Inertia', content: 'Bodies keep moving.' })).not.toHaveProperty('correctOptionId');
  });
});
