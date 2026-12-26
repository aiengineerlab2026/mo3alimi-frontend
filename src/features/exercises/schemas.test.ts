import { describe, expect, it } from 'vitest';
import { learnerExerciseSchema, notificationHref, percent } from './schemas';

const id = '00000000-0000-4000-8000-000000000001';

describe('exercises view helpers', () => {
  it('links each notification kind to its page', () => {
    expect(notificationHref('ar', { kind: 'exercise_assigned', targetId: id })).toBe(`/ar/exercises/${id}`);
    expect(notificationHref('en', { kind: 'course_invite', targetId: id })).toBe(`/en/explore/${id}`);
    expect(notificationHref('en', { kind: 'message', targetId: id })).toBe(`/en/messages/${id}`);
  });

  it('shows scores as whole percents', () => {
    expect(percent(null)).toBeNull();
    expect(percent(0.666)).toBe(67);
  });

  it('drops any answer key the learner view should not carry', () => {
    const v = learnerExerciseSchema.parse({
      id, title: 'x', courseTitle: 'c', language: 'en', status: 'in_progress', total: 1, currentIndex: 0, score: null, answered: [],
      current: { position: 0, type: 'short_answer', prompt: 'p', options: null, expectedAnswer: 'KEY', rubric: 'R' },
    });
    expect(JSON.stringify(v)).not.toMatch(/KEY|"R"/);
  });
});
