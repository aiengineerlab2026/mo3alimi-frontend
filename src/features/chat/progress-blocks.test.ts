import { describe, expect, it } from 'vitest';
import { splitProgress } from './progress-blocks';

describe('splitProgress', () => {
  it('lifts valid blocks out of the text and drops invalid or half-streamed ones', () => {
    const reply = [
      'You are doing well.',
      '```progress\n{"course": "Algebra", "percent": 40, "done": 7, "total": 18}\n```',
      '```progress\n{"course": "Bad", "percent": 140, "done": 1, "total": 2}\n```',
      '```progress\nnot json\n```',
      'Keep going!',
      '```progress\n{"course": "Half',
    ].join('\n');
    const { text, charts } = splitProgress(reply);
    expect(charts).toEqual([{ course: 'Algebra', percent: 40, done: 7, total: 18 }]);
    expect(text).toBe('You are doing well.\n\n\n\nKeep going!');
  });

  it('keeps a learner name on staff charts', () => {
    expect(splitProgress('```progress\n{"learner": "Lina Haddad", "course": "Algebra", "percent": 6, "done": 1, "total": 18}\n```').charts).toEqual([{ learner: 'Lina Haddad', course: 'Algebra', percent: 6, done: 1, total: 18 }]);
  });

  it('leaves ordinary replies untouched', () => {
    expect(splitProgress('Plain **answer**')).toEqual({ text: 'Plain **answer**', charts: [] });
  });
});
