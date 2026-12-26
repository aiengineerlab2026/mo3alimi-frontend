'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { bff } from '@/features/courses/client-api';
import { threadSchema } from './schemas';

export type StripPerson = { key: string; name: string; threadId: string | null; userId: string; unread: boolean };
const TONES = ['bg-brand-soft text-brand', 'bg-amber-soft text-[#7A4E06]', 'bg-success-soft text-success', 'bg-violet-soft text-violet'];
export const toneOf = (key: string) => TONES[[...key].reduce((n, c) => n + c.charCodeAt(0), 0) % TONES.length] ?? TONES[0];

function Face({ p, active }: { p: StripPerson; active: boolean }) {
  return (
    <>
      <span
        aria-hidden="true"
        className={cn(
          'flex size-[50px] items-center justify-center rounded-full text-xl font-semibold uppercase ring-2 ring-offset-2 ring-offset-white dark:ring-offset-panel',
          toneOf(p.userId),
          p.unread ? 'ring-[#25D366]' : active ? 'ring-brand' : 'ring-line',
        )}
      >
        {p.name.slice(0, 1)}
      </span>
      <span className={cn('max-w-16 truncate text-[11.5px]', p.unread || active ? 'font-semibold text-ink' : 'text-ink-muted')} dir="auto">
        {p.name.split(/\s+/)[0]}
      </span>
    </>
  );
}

/**
 * Learners on top (like WhatsApp status): one round avatar per conversation, then the people you may message who have
 * none yet. A green ring marks unread messages; the chosen conversation fills the space below.
 */
export function MessagesStrip({ lang, people, activeId, unreadLabel }: { lang: string; people: StripPerson[]; activeId: string | null; unreadLabel: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const item = 'flex w-16 flex-none flex-col items-center gap-1.5 rounded-xl py-1 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none';
  return (
    <ul className="flex flex-none gap-2.5 overflow-x-auto border-b border-[#ECE7DD] bg-white px-3.5 py-3 dark:border-line dark:bg-panel">
      {people.map((p) => (
        <li key={p.key}>
          {p.threadId ? (
            <Link href={`/${lang}/messages/${p.threadId}`} aria-current={p.threadId === activeId ? 'page' : undefined} aria-label={`${p.name}${p.unread ? ` (${unreadLabel})` : ''}`} className={item}>
              <Face p={p} active={p.threadId === activeId} />
            </Link>
          ) : (
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              aria-label={p.name}
              className={cn(item, 'h-auto px-0 hover:bg-transparent')}
              onClick={() => {
                setBusy(true);
                bff('/messages/threads', threadSchema, { method: 'POST', body: { userId: p.userId } }).then(
                  (t) => router.push(`/${lang}/messages/${t.id}`),
                  () => setBusy(false),
                );
              }}
            >
              <Face p={p} active={false} />
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}
