'use client';

import { Check, CircleAlert, History, ListChecks, MessagesSquare, Pencil, Search, Trash2, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { bff } from '@/features/courses/client-api';
import { NavDot, NavSection } from '@/features/shell/NavSection';
import { chatsChanged, resetChat, useLive } from './live-chat';

const RECENT = 5;
const listSchema = z.object({ items: z.array(z.object({ id: z.uuid(), kind: z.string(), title: z.string(), updatedAt: z.coerce.date(), messageCount: z.number().int().catch(0) })) });
type Item = z.output<typeof listSchema>['items'][number];

type Labels = { recentChats: string; untitledChat: string; deleteChat: string; deleteChatConfirm: string; allChats: string };

/** The user's chats, newest first (AI titles), reloaded whenever one is created, renamed or deleted. */
function useChats(limit: number, enabled = true) {
  const [items, setItems] = useState<Item[]>([]);
  const [version] = useLive<'titleVersion'>('titleVersion');
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    // ponytail: newest 50 filtered client-side; add a kind filter to the API if non-chat conversations crowd it out.
    bff('/conversations?limit=50', listSchema).then(
      (r) => live && setItems(r.items.filter((c) => c.kind === 'general').slice(0, limit)),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [version, limit, enabled]);
  return items;
}

/** The open chat's AI title, once it has one. */
export function useChatTitle(id: string | null) {
  const items = useChats(50, id !== null);
  return id ? (items.find((c) => c.id === id)?.title ?? '') : '';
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

type PageLabels = Labels & {
  selectAll: string;
  chatsCount: string;
  searchChats: string;
  selectDay: string;
  selectMany: string;
  doneSelecting: string;
  today: string;
  yesterday: string;
  messagesCount: string;
  renameChat: string;
  saveTitle: string;
  cancelRename: string;
  removedWarning: string;
  selectedCount: string;
  clearSelection: string;
  removeN: string;
  removeSelectedConfirm: string;
  noMatch: string;
};

/**
 * The chat history page (design "Timeline"): chats grouped by day on a line. Tick a chat, a day or all of them and
 * remove them from the dark bar; every chat renames in place or removes on its own. Opening one loads it into the
 * chat panel beside it. ponytail: the newest 50 chats (the API's page size); add paging when people keep more.
 */
export function ChatHistoryPage({ t, lang, empty, emptyBody }: { t: PageLabels; lang: string; empty: string; emptyBody: string }) {
  const items = useChats(50);
  const [active] = useLive<'conversationId'>('conversationId');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [selecting, setSelecting] = useState(false);
  const [editing, setEditing] = useState<{ id: string; title: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const name = (c: Item) => c.title || t.untitledChat;
  const shown = items.filter((c) => name(c).toLocaleLowerCase(lang).includes(query.trim().toLocaleLowerCase(lang)));
  const chosen = items.filter((c) => picked.has(c.id));
  const time = new Intl.DateTimeFormat(lang, { timeStyle: 'short' });
  const date = new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long' });
  const num = new Intl.NumberFormat(lang);
  const dayOf = (d: Date) => {
    const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86_400_000);
    return days === 0 ? t.today : days === 1 ? t.yesterday : date.format(d);
  };
  const groups = [...Map.groupBy(shown, (c) => dayOf(c.updatedAt))];
  const toggle = (ids: string[], on: boolean) =>
    setPicked((cur) => {
      const next = new Set(cur);
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
      return next;
    });

  const rename = async () => {
    if (!editing?.title.trim()) return;
    setBusy(true);
    try {
      await bff(`/conversations/${editing.id}`, z.unknown(), { method: 'PATCH', body: { title: editing.title.trim() } });
      setEditing(null);
      chatsChanged();
    } catch {
      // ponytail: a failed rename keeps the field open with the text; the list stays as it was.
    } finally {
      setBusy(false);
    }
  };
  const removeChosen = async () => {
    if (!chosen.length || !confirm(t.removeSelectedConfirm.replace('{n}', num.format(chosen.length)))) return;
    setBusy(true);
    await Promise.allSettled(chosen.map((c) => bff(`/conversations/${c.id}`, z.unknown(), { method: 'DELETE' })));
    if (active && picked.has(active)) resetChat();
    setPicked(new Set());
    setBusy(false);
    chatsChanged();
  };

  if (!items.length)
    return (
      <div className="rounded-2xl border border-dashed border-line bg-field p-8 text-center">
        <p className="font-medium">{empty}</p>
        <p className="mt-1 text-sm text-subtle">{emptyBody}</p>
      </div>
    );
  const allOn = shown.length > 0 && shown.every((c) => picked.has(c.id));
  const someOn = shown.some((c) => picked.has(c.id));
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-[#EFE6D4] bg-white px-3 py-2 dark:border-line dark:bg-panel">
        {/* Native checkboxes: shadcn's Checkbox (Base UI) emits an inline style the nonce CSP blocks. */}
        {selecting ? (
          <Label className="gap-2 text-[13px] font-medium">
            <input type="checkbox" className="size-[18px] accent-brand" checked={allOn} ref={(el) => void (el && (el.indeterminate = someOn && !allOn))} onChange={(e) => toggle(shown.map((c) => c.id), e.target.checked)} />
            {t.selectAll}
          </Label>
        ) : null}
        <span className="text-[12.5px] text-subtle">{t.chatsCount.replace('{n}', num.format(shown.length))}</span>
        <Button
          type="button"
          variant={selecting ? 'secondary' : 'outline'}
          size="sm"
          aria-pressed={selecting}
          onClick={() => {
            setSelecting(!selecting);
            setPicked(new Set());
          }}
        >
          {selecting ? <X aria-hidden="true" /> : <ListChecks aria-hidden="true" />}
          {selecting ? t.doneSelecting : t.selectMany}
        </Button>
        <span className="flex-1" />
        <div className="relative w-full sm:w-56">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden="true" />
          <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.searchChats} aria-label={t.searchChats} className="h-10 rounded-xl ps-9" dir="auto" />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {groups.length ? null : <p className="p-4 text-sm text-subtle">{t.noMatch}</p>}
        <ol>
          {groups.map(([day, chats], gi) => {
            const ids = chats.map((c) => c.id);
            const dayOn = ids.every((id) => picked.has(id));
            return (
              <li key={day} className="flex gap-3.5">
                <span className="flex w-3.5 flex-col items-center" aria-hidden="true">
                  <span className={cn('mt-1 size-3 flex-none rounded-full', gi === 0 ? 'bg-brand shadow-[0_0_0_4px_rgb(36_86_214/.15)]' : 'bg-[#D6CCB8] shadow-[0_0_0_4px_rgb(214_204_184/.3)]')} />
                  {gi < groups.length - 1 ? <span className="mt-1.5 w-0.5 flex-1 bg-[#E8DFCE] dark:bg-line" /> : null}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1.5 pb-3">
                  <span className="flex items-center gap-2">
                    <strong className="text-[13px] font-semibold text-subtle">{day}</strong>
                    {selecting ? (
                      <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => toggle(ids, !dayOn)} aria-pressed={dayOn}>
                        <ListChecks aria-hidden="true" />
                        {t.selectDay}
                      </Button>
                    ) : null}
                  </span>
                  <ul className="flex flex-col gap-1.5">
                    {chats.map((c) => {
                      const on = picked.has(c.id);
                      const edit = editing?.id === c.id ? editing : null;
                      return (
                        <li key={c.id} className={cn('flex items-center gap-2.5 rounded-xl border px-3 py-2.5', on || c.id === active ? 'border-[#CBD8F3] bg-[#F4F7FE] dark:border-brand/40 dark:bg-brand/10' : 'border-[#EFE6D4] bg-white dark:border-line dark:bg-panel')}>
                          {selecting ? <input type="checkbox" className="size-[18px] flex-none accent-brand" checked={on} onChange={(e) => toggle([c.id], e.target.checked)} aria-label={name(c)} /> : null}
                          {edit ? (
                            <form
                              className="flex min-w-0 flex-1 items-center gap-1.5"
                              onSubmit={(e) => {
                                e.preventDefault();
                                void rename();
                              }}
                            >
                              <Input autoFocus maxLength={80} value={edit.title} disabled={busy} aria-label={t.renameChat} onChange={(e) => setEditing({ id: c.id, title: e.target.value })} onKeyDown={(e) => e.key === 'Escape' && setEditing(null)} className="h-8 rounded-[9px] font-semibold" dir="auto" />
                              <Button type="submit" size="icon-sm" disabled={busy || !edit.title.trim()} aria-label={t.saveTitle} title={t.saveTitle} className="size-[30px] rounded-[9px]">
                                <Check aria-hidden="true" />
                              </Button>
                              <Button type="button" variant="secondary" size="icon-sm" onClick={() => setEditing(null)} aria-label={t.cancelRename} title={t.cancelRename} className="size-[30px] rounded-[9px]">
                                <X aria-hidden="true" />
                              </Button>
                            </form>
                          ) : (
                            <>
                              <Link href={`/${lang}/chats?c=${c.id}`} scroll={false} aria-current={c.id === active ? 'true' : undefined} className="flex min-w-0 flex-1 flex-col gap-0.5 rounded-md focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
                                <strong className="truncate text-[13.5px] font-semibold hover:underline" dir="auto">
                                  {name(c)}
                                </strong>
                                <span className="text-xs text-subtle">
                                  {time.format(c.updatedAt)} · {t.messagesCount.replace('{n}', num.format(c.messageCount))}
                                </span>
                              </Link>
                              <Button type="button" variant="ghost" size="icon-sm" aria-label={`${t.renameChat}: ${name(c)}`} title={t.renameChat} onClick={() => setEditing({ id: c.id, title: c.title })} className="size-7 rounded-lg">
                                <Pencil aria-hidden="true" />
                              </Button>
                              <Button type="button" variant="ghost" size="icon-sm" aria-label={`${t.deleteChat}: ${name(c)}`} title={t.deleteChat} onClick={() => remove(t, c, active)} className="size-7 rounded-lg">
                                <Trash2 aria-hidden="true" />
                              </Button>
                            </>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      <p className="flex items-center gap-2.5 rounded-xl border border-[#F3C7BF] bg-danger-soft px-3 py-2.5 text-[12.5px] text-[#7A1F15] dark:text-danger">
        <CircleAlert className="size-4 flex-none" aria-hidden="true" />
        {t.removedWarning}
      </p>
      {chosen.length ? (
        <div role="region" aria-label={t.selectedCount.replace('{n}', num.format(chosen.length))} className="flex items-center gap-3 rounded-[14px] bg-[#141A26] px-3.5 py-2.5 text-[13px] text-white shadow-[0_14px_28px_-16px_rgb(20_26_38/.7)]">
          <b className="flex-none">{t.selectedCount.replace('{n}', num.format(chosen.length))}</b>
          <span className="min-w-0 flex-1 truncate text-[#9AA3B5]" dir="auto">
            {new Intl.ListFormat(lang, { style: 'short', type: 'unit' }).format(chosen.map(name))}
          </span>
          <Button type="button" variant="ghost" size="sm" onClick={() => setPicked(new Set())} className="text-[#C9D3EA] hover:bg-white/10 hover:text-white">
            <X aria-hidden="true" />
            {t.clearSelection}
          </Button>
          <Button type="button" size="sm" disabled={busy} onClick={() => void removeChosen()} className="rounded-[9px] bg-[#C23B2E] font-semibold text-white hover:bg-[#A93226]">
            <Trash2 aria-hidden="true" />
            {t.removeN.replace('{n}', num.format(chosen.length))}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
