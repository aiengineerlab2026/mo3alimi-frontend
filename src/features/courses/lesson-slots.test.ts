import { describe, expect, it } from 'vitest';
import { fillSlots, questionNeedsFiles, rememberAnswer, sanitizeSlotValue } from './lesson-slots';
import type { Part } from './types';

function q(type: Part['type'], question: string, content = ''): Part {
  return { type, question, content } as Part;
}

describe('lesson slots', () => {
  it('substitutes answers into later parts and ignores unknown keys', () => {
    const slots = rememberAnswer({}, 2, 'Your example', 'a bicycle');
    expect(fillSlots('Using {{p3}} ({{answer}}) keep going {{missing}}.', slots)).toBe('Using a bicycle (a bicycle) keep going .');
    expect(fillSlots('Hi {{your-example}}.', slots)).toBe('Hi a bicycle.');
  });

  it('does not let an answer inject a new placeholder', () => {
    const slots = rememberAnswer({}, 0, 'Name', '{{p2}} <script>');
    expect(sanitizeSlotValue('{{p2}}')).toBe('p2');
    expect(fillSlots('Later {{p1}}', slots)).toBe('Later p2 <script>');
  });

  it('detects questions that ask for a file', () => {
    expect(questionNeedsFiles(q('interactive_question', 'Upload a PDF of your notes'))).toBe(true);
    expect(questionNeedsFiles(q('open_question', 'أرفق ملف المشروع'))).toBe(true);
    expect(questionNeedsFiles(q('interactive_question', 'What is your name?'))).toBe(false);
    expect(questionNeedsFiles(q('multiple_choice', 'Upload a file'))).toBe(false);
  });
});
