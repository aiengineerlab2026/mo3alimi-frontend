'use client';

import { History, MessageSquare, MessagesSquare, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { bff } from '@/features/courses/client-api';
import { NavDot, NavSection } from '@/features/shell/NavSection';
import { chatsChanged, resetChat, useLive } from './live-chat';

const RECENT = 5;
const listSchema = z.object({ items: z.array(z.object({ id: z.uuid(), kind: z.string(), title: z.string() })) });
type Item = z.output<typeof listSchema>['items'][number];

type Labels = { recentChats: string; untitledChat: string; deleteChat: string; deleteChatConfirm: string; allChats: string };

/** The user's chats, newest first (AI titles), reloaded whenever one is created, renamed or deleted. */
function useChats(limit: number) {
  const [items, setItems] = useState<Item[]>([]);
  const [version] = useLive<'titleVersion'>('titleVersion');
  useEffect(() => {
    let live = true;
    // ponytail: newest 50 filtered client-side; add a kind filter to the API if non-chat conversations crowd it out.
    bff('/conversations?limit=50', listSchema).then(
      (r) => live && setItems(r.items.filter((c) => c.kind === 'general').slice(0, limit)),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [version, limit]);
  return items;
}

/** Deletes a chat after a confirm; the open one empties the panel. */
const remove = (t: Labels, c: Item, active: string | null) => {
  if (!confirm(t.deleteChatConfirm)) return;
  void bff(`/conversations/${c.id}`, z.unknown(), { method: 'DELETE' }).then(() => {
    if (c.id === active) resetChat();
    chatsChanged();
  }, () => undefined);
};

/**
 * Sidebar section: the latest chats and a link to all of them. Opening one loads it into the chat panel on the page
 * you're on: the main view doesn't change.
 */
export function ChatHistory({ t, lang, open, onToggle }: { t: Labels; lang: string; open: boolean; onToggle: () => void }) {
  const path = usePathname();
  const items = useChats(RECENT);
  const [active] = useLive<'conversationId'>('conversationId');
  if (!items.length) return null;
  return (
    <NavSection label={t.recentChats} icon={<MessagesSquare className="size-5 flex-none rtl:-scale-x-100" aria-hidden="true" />} open={open} onToggle={onToggle}>
      {items.map((c) => (
        <div key={c.id} className={cn('group flex h-[34px] flex-none items-center rounded-xl', c.id === active ? 'font-medium text-white' : 'text-[#C9D3EA] hover:bg-white/10 hover:text-white')}>
          <Link
            href={`${path}?c=${c.id}`}
            scroll={false}
            title={c.title || t.untitledChat}
            aria-current={c.id === active ? 'true' : undefined}
            className="flex h-full min-w-0 flex-1 items-center gap-3 rounded-xl ps-5 text-sm focus-visible:ring-3 focus-visible:ring-white/60 focus-visible:outline-none"
          >
            <NavDot active={c.id === active} />
            <span className="truncate" dir="auto">
              {c.title || t.untitledChat}
            </span>
          </Link>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`${t.deleteChat}: ${c.title || t.untitledChat}`}
            title={t.deleteChat}
            className="me-1 size-7 flex-none rounded-lg text-white/60 opacity-0 group-hover:opacity-100 hover:bg-white/10 hover:text-white focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none"
            onClick={() => remove(t, c, active)}
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      ))}
      <Link href={`/${lang}/chats`} aria-current={path === `/${lang}/chats` ? 'page' : undefined} className="flex h-[34px] flex-none items-center gap-3 rounded-xl ps-[18px] text-sm text-[#C9D3EA] hover:bg-white/10 hover:text-white focus-visible:ring-3 focus-visible:ring-white/60 focus-visible:outline-none aria-[current=page]:font-medium aria-[current=page]:text-white">
        <History className="size-3 flex-none" aria-hidden="true" />
        {t.allChats}
      </Link>
    </NavSection>
  );
}

/** The chat history page: every chat (up to 50), opened in the chat panel beside it. */
export function ChatHistoryPage({ t, lang, empty, emptyBody }: { t: Labels; lang: string; empty: string; emptyBody: string }) {
  const items = useChats(50);
  const [active] = useLive<'conversationId'>('conversationId');
  if (!items.length)
    return (
      <div className="rounded-2xl border border-dashed border-line bg-field p-8 text-center">
        <p className="font-medium">{empty}</p>
        <p className="mt-1 text-sm text-subtle">{emptyBody}</p>
      </div>
    );
  return (
    <ul className="flex min-h-0 flex-col divide-y divide-line-soft overflow-y-auto rounded-2xl border border-line bg-white shadow-card dark:bg-panel">
      {items.map((c) => (
        <li key={c.id} className={cn('group flex items-center gap-2 pe-2', c.id === active && 'bg-brand-soft/60')}>
          <Link href={`/${lang}/chats?c=${c.id}`} scroll={false} aria-current={c.id === active ? 'true' : undefined} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 hover:bg-field focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
            <MessageSquare className="size-4 flex-none text-subtle rtl:-scale-x-100" aria-hidden="true" />
            <span className="truncate font-medium" dir="auto">
              {c.title || t.untitledChat}
            </span>
          </Link>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={`${t.deleteChat}: ${c.title || t.untitledChat}`} title={t.deleteChat} onClick={() => remove(t, c, active)}>
            <Trash2 aria-hidden="true" />
          </Button>
        </li>
      ))}
    </ul>
  );
}
