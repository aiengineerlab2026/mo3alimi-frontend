import { describe, expect, it } from 'vitest';
import { askedCount } from './schemas';

describe('askedCount', () => {
  it('reads the question count the teacher typed', () => {
    expect(askedCount('add 20 questions, focusing on add definition and apply adding through test sum of two or three numbers')).toBe(20);
    expect(askedCount('write 3 hard questions')).toBe(3);
    expect(askedCount('أضف ١٥ سؤالا عن الجمع')).toBe(15);
    expect(askedCount('50 questions')).toBe(20);
    expect(askedCount('sum of 2 or 3 numbers')).toBeNull();
  });
});

import { evenMarks } from './ExamActions';
describe('evenMarks', () => {
  it('splits the grade with the remainder on the first questions', () => {
    expect(evenMarks(20, 3)).toEqual([7, 7, 6]);
    expect(evenMarks(10, 5)).toEqual([2, 2, 2, 2, 2]);
  });
});
