import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import en from '@/i18n/dictionaries/en.json';
import { SectionAudienceFields } from './AudienceFields';
import { audienceSchema, courseSchema, sectionSchema, type AudienceOverride } from './types';

const t = en.courses;
const course = audienceSchema.parse({ targetAudience: 'Engineering students', difficulty: 'advanced', prerequisites: 'Calculus I' });

describe('SectionAudienceFields', () => {
  it('starts every field on the course setting and only stores what the teacher overrides', () => {
    const onChange = vi.fn<(a: string, o: AudienceOverride) => void>();
    const { rerender } = render(<SectionAudienceFields t={t} course={course} audience="" override={{}} onChange={onChange} />);
    const difficulty = screen.getByLabelText<HTMLSelectElement>('Difficulty');
    expect(difficulty.selectedOptions[0]?.textContent).toBe('Course setting (Advanced)');
    expect(screen.getByLabelText<HTMLSelectElement>('Teaching style').selectedOptions[0]?.textContent).toBe('Course setting (Let AI choose)');
    expect(screen.getByLabelText<HTMLTextAreaElement>('Target audience').placeholder).toBe('Course audience: Engineering students');

    fireEvent.change(difficulty, { target: { value: 'beginner' } });
    expect(onChange).toHaveBeenLastCalledWith('', { difficulty: 'beginner' });
    fireEvent.change(difficulty, { target: { value: '' } });
    expect(onChange).toHaveBeenLastCalledWith('', { difficulty: null }); // AI chooses for this section

    rerender(<SectionAudienceFields t={t} course={course} audience="" override={{ difficulty: 'beginner', prerequisites: 'Algebra' }} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText('Difficulty'), { target: { value: '__inherit' } });
    expect(onChange).toHaveBeenLastCalledWith('', { prerequisites: 'Algebra' });
    fireEvent.change(screen.getByLabelText('Prerequisites'), { target: { value: '  ' } });
    expect(onChange).toHaveBeenLastCalledWith('', { difficulty: 'beginner' }); // cleared text inherits again
  });
});

describe('audience schemas', () => {
  it('read courses and sections from before audience settings as unset', () => {
    const base = { id: '00000000-0000-4000-8000-000000000000', title: 'C', language: 'en', description: '', status: 'draft', sectionCount: 0, createdAt: '2026-01-01', updatedAt: '2026-01-01' };
    expect(courseSchema.parse(base).audience).toMatchObject({ targetAudience: '', difficulty: null, prerequisites: '' });
    expect(sectionSchema.shape.audienceOverride.parse(undefined)).toEqual({});
  });
});
