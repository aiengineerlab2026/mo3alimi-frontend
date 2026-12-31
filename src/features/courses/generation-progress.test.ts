import { describe, expect, it } from 'vitest';
import { examStage, lessonStage, percentAt, waitingExamStage } from './generation-progress';

describe('percentAt', () => {
  it('starts at the stage start, rises with time, and stays below 100', () => {
    const s = lessonStage('generating', new Date(0).toISOString());
    expect(percentAt(s, 0)).toBe(40);
    expect(percentAt(s, 60_000)).toBeGreaterThan(55);
    expect(percentAt(s, 1e9)).toBe(75);
    expect(percentAt(examStage(0), 1e9)).toBe(99);
  });
  it('moves a new lesson\'s exam with its parts, then on from 20%', () => {
    const parts = lessonStage('reviewing', new Date(0).toISOString());
    expect(percentAt(waitingExamStage(parts), 1e9)).toBe(49);
    expect(percentAt(examStage(0, true), 0)).toBe(20);
  });
  it('shows the start of the range before the work starts', () => {
    expect(percentAt(examStage(null), 5e5)).toBe(0);
    expect(percentAt(lessonStage('reviewing', null), 5e5)).toBe(75);
  });
});
