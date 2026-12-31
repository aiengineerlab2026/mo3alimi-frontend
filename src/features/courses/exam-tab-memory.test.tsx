import { act, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { ExamTabLink, rememberExamTab } from './exam-tab-memory';

it('the Exam tab reopens the exam last open in that lesson, and only that lesson', () => {
  render(
    <>
      <ExamTabLink lessonId="L1" href="/l/L1/exam" className="" current={false}>one</ExamTabLink>
      <ExamTabLink lessonId="L2" href="/l/L2/exam" className="" current={false}>two</ExamTabLink>
    </>,
  );
  expect(screen.getByText('one').closest('a')?.getAttribute('href')).toBe('/l/L1/exam');
  act(() => rememberExamTab('L1', '/c/x/assessments/A1'));
  expect(screen.getByText('one').closest('a')?.getAttribute('href')).toBe('/c/x/assessments/A1');
  expect(screen.getByText('two').closest('a')?.getAttribute('href')).toBe('/l/L2/exam');
});
