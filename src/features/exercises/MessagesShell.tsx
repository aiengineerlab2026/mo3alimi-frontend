import type { ReactNode } from 'react';
import type { Dictionary } from '@/i18n/get-dictionary';
import { MessagesStrip, type StripPerson } from './MessagesStrip';
import type { contactsSchema, threadsSchema } from './schemas';
import type { z } from 'zod';

/** Messages page frame (design: "Learners on top"): avatars across the top, the chosen conversation below. */
export function MessagesShell({ t, lang, threads, contacts, activeId, children }: { t: Dictionary['inbox']; lang: string; threads: z.output<typeof threadsSchema>; contacts: z.output<typeof contactsSchema>; activeId: string | null; children: ReactNode }) {
  const withThread = new Set(threads.items.map((th) => th.other.id));
  const people: StripPerson[] = [
    ...threads.items.map((th) => ({ key: th.id, name: th.other.displayName, threadId: th.id, userId: th.other.id, unread: th.unread })),
    ...[...contacts.learners, ...contacts.teachers].filter((c) => !withThread.has(c.id)).map((c) => ({ key: c.id, name: c.displayName, threadId: null, userId: c.id, unread: false })),
  ];
  return (
    <div className="flex h-[calc(100dvh-16rem)] min-h-80 flex-col overflow-hidden rounded-[18px] border border-[#ECE7DD] bg-white dark:border-line dark:bg-panel">
      {people.length ? <MessagesStrip lang={lang} people={people} activeId={activeId} unreadLabel={t.unread} /> : null}
      {children}
    </div>
  );
}
