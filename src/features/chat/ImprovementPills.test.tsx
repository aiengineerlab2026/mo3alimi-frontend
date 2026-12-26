import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import en from '@/i18n/dictionaries/en.json';
import { ImprovementPills, type Suggestion } from './ImprovementPills';

vi.mock('next/navigation', () => ({ usePathname: () => '/en/teacher', useRouter: () => ({ push: vi.fn() }) }));

const s = (lessonTitle: string, again = false): Suggestion => ({ kind: 'improvement', studentId: '00000000-0000-4000-8000-000000000001', studentName: 'Younus', lessonId: crypto.randomUUID(), lessonTitle, courseTitle: 'Maths', rating: 'fair', again });

describe('ImprovementPills', () => {
  it('shows one filled chip per weak lesson and one light Message chip per learner', () => {
    render(<ImprovementPills t={en.chat} items={[s('Addition'), s('Multiply', true)]} />);
    expect(screen.getByText('Next steps')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Assign Addition practice to Younus' }).className).toContain('bg-brand');
    expect(screen.getByRole('button', { name: 'Assign more Multiply practice to Younus' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Message Younus' })).toHaveLength(1);
  });
});
