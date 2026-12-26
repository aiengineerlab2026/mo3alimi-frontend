import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import en from '@/i18n/dictionaries/en.json';
import { MessageThread } from './MessageThread';

vi.mock('@/features/chat/stick-to-end', () => ({ useStickChatToEnd: () => null }));

const id = '00000000-0000-4000-8000-000000000001';
const at = new Date();
const convo = {
  thread: { id, other: { id, displayName: 'Younus Alaa', role: 'student' as const }, asTeacher: true, lastMessage: null, unread: false, updatedAt: at },
  canWrite: true,
  messages: [
    { id: '00000000-0000-4000-8000-000000000002', body: 'Miss, I didn’t understand addends 😕', mine: false, createdAt: at },
    { id: '00000000-0000-4000-8000-000000000003', body: 'No problem! 💪', mine: true, createdAt: at },
  ],
};

describe('MessageThread', () => {
  it('shows emoji in bubbles, the safety note and a Today separator, and inserts a picked emoji at the cursor', () => {
    render(<MessageThread t={en.inbox} lang="en" initial={convo} subtitle="Mathematics Bedaya" />);
    expect(screen.getByText('Miss, I didn’t understand addends 😕')).toBeTruthy();
    expect(screen.getByText(en.inbox.safetyNote)).toBeTruthy();
    expect(screen.getByText('Today')).toBeTruthy();
    expect(screen.getByText('Mathematics Bedaya')).toBeTruthy();

    const box = screen.getByLabelText<HTMLTextAreaElement>(en.inbox.writePh);
    fireEvent.change(box, { target: { value: 'Great job' } });
    box.setSelectionRange(5, 5);
    fireEvent.click(screen.getByRole('button', { name: en.inbox.emoji }));
    fireEvent.click(screen.getByRole('button', { name: '👍' }));
    expect(box.value).toBe('Great👍 job');
  });
});
