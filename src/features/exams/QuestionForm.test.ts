import { describe, expect, it } from 'vitest';
import { choice } from './QuestionForm';

describe('choice', () => {
  it('keeps the correct option when empty rows before it are dropped', () => {
    expect(choice(['', '4', ' ', '5'], 3)).toEqual({ options: ['4', '5'], correctIndex: 1 });
    expect(choice(['a', 'b'], 0)).toEqual({ options: ['a', 'b'], correctIndex: 0 });
  });
});
