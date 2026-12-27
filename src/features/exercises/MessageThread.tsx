'use client';

import { SendHorizontal, ShieldCheck } from 'lucide-react';
import { Fragment, useEffect, useRef, useState } from 'react';
import { cn } from 'cn';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useStickChatToEnd } from '@/features/chat/stick-to-end';
import { submitOnEnter } from '@/features/chat/submit-on-enter';
import { bff, ClientApiError } from '@/features/courses/client-api';
import type { Dictionary } from '@/i18n/get-dictionary';
import { EmojiPicker } from './EmojiPicker';
import { toneOf } from './MessagesStrip';
import { conversationSchema, type Conversation } from './schemas';
import { Label } from '@/components/ui/label';

const POLL_MS = 5000;
const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

/** One-to-one conversation (WhatsApp-style bubbles, date separators, emoji); polls while the tab is visible. */
export function MessageThread({ t, lang, initial, subtitle }: { t: Dictionary['inbox']; lang: string; initial: Conversation; subtitle: string }) {
  const [data, setData] = useState(initial);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const id = initial.thread.id;
  useEffect(() => {
    // ponytail: polling; switch to SSE if threads get busy.
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') bff(`/messages/threads/${id}`, conversationSchema).then(setData, () => undefined);
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [id]);
  const scroller = useStickChatToEnd(data.messages.length);
  const time = new Intl.DateTimeFormat(lang, { timeStyle: 'short' });
  const rel = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
  const dayLabel = (d: Date) => {
    const days = Math.round((new Date(new Date().toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86_400_000);
    const s = days <= 1 ? rel.format(-days, 'day') : new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(d);
    return s.charAt(0).toLocaleUpperCase(lang) + s.slice(1);
  };

  /** Puts the emoji where the cursor is (or at the end), like WhatsApp. */
  function insert(emoji: string) {
    const el = field.current;
    const at = el?.selectionStart ?? body.length;
    const end = el?.selectionEnd ?? at;
    setBody((b) => b.slice(0, at) + emoji + b.slice(end));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at + emoji.length, at + emoji.length);
    });
  }

  async function send() {
    const text = body.trim();
    if (!text || busy) return;
    setBusy(true);
    setError(null);
    try {
      setData(await bff(`/messages/threads/${id}/messages`, conversationSchema, { method: 'POST', body: { body: text } }));
      setBody('');
    } catch (e) {
      setError((e instanceof ClientApiError ? (t.errors as Record<string, string>)[e.code] : undefined) ?? t.failed);
    } finally {
      setBusy(false);
    }
  }

  const other = data.thread.other;
  const bubble = 'relative max-w-[70%] rounded-[10px] px-2.5 pt-1.5 pb-1 text-[13.5px] leading-[1.45] text-[#111B21] shadow-[0_1px_0.5px_rgba(11,20,26,.13)] dark:text-white';
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-none items-center gap-3 border-b border-[#ECE7DD] bg-[#F0F2F5] px-3.5 py-2.5 dark:border-line dark:bg-[#202C33]">
        <span aria-hidden="true" className={cn('flex size-10 flex-none items-center justify-center rounded-full font-semibold uppercase', toneOf(other.id))}>
          {other.displayName.slice(0, 1)}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <strong className="truncate text-[14.5px] font-semibold" dir="auto">
            {other.displayName}
          </strong>
          {subtitle ? (
            <span className="truncate text-xs text-ink-muted" dir="auto">
              {subtitle}
            </span>
          ) : null}
        </span>
      </header>
      <div ref={scroller} className="m3-chat-wallpaper min-h-0 flex-1 overflow-y-auto px-4 py-3.5" aria-live="polite">
        <ul className="flex min-h-full flex-col justify-end gap-1.5">
          <li className="mb-1 flex items-start gap-1.5 self-center rounded-lg bg-[#FFF6D6] px-3 py-1.5 text-center text-[11.5px] leading-[1.45] text-[#54656F] shadow-[0_1px_0.5px_rgba(11,20,26,.1)] dark:bg-[#1D2B33] dark:text-white/70">
            <ShieldCheck className="mt-px size-3.5 flex-none" aria-hidden="true" />
            {t.safetyNote}
          </li>
          {data.messages.map((m, i) => {
            const prev = data.messages[i - 1];
            return (
              <Fragment key={m.id}>
                {!prev || dayKey(prev.createdAt) !== dayKey(m.createdAt) ? (
                  <li className="my-1 self-center rounded-lg bg-white px-2.5 py-1 text-[11.5px] text-[#54656F] shadow-[0_1px_0.5px_rgba(11,20,26,.13)] dark:bg-[#1D2B33] dark:text-white/70">{dayLabel(m.createdAt)}</li>
                ) : null}
                <li className={cn(bubble, m.mine ? 'self-end rounded-se-[2px] bg-[#D9FDD3] dark:bg-[#005C4B]' : 'self-start rounded-ss-[2px] bg-white dark:bg-[#202C33]')}>
                  <span className="whitespace-pre-wrap break-words" dir="auto">
                    {m.body}
                  </span>
                  <time dateTime={m.createdAt.toISOString()} className="float-end ms-2.5 mt-1.5 -mb-0.5 text-[10.5px] text-[#667781] dark:text-white/60">
                    {time.format(m.createdAt)}
                  </time>
                </li>
              </Fragment>
            );
          })}
        </ul>
      </div>
      {data.canWrite ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
          className="flex flex-none items-end gap-2 bg-[#F0F2F5] px-2.5 py-2 dark:bg-[#202C33]"
        >
          <div className="flex min-h-[42px] min-w-0 flex-1 items-end gap-1 rounded-[21px] bg-white px-1.5 py-1 shadow-[0_1px_1px_rgba(11,20,26,.06)] dark:bg-[#2A3942]">
            <EmojiPicker label={t.emoji} onPick={insert} />
            <Label className="font-normal leading-[inherit] text-[length:inherit] select-auto sr-only" htmlFor="m3-dm">
              {t.writePh}
            </Label>
            <Textarea
              id="m3-dm"
              ref={field}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              onKeyDown={(e) => submitOnEnter(e, () => void send())}
              rows={1}
              maxLength={4000}
              placeholder={t.writePh}
              disabled={busy}
              className="max-h-32 min-h-8 resize-none border-0 bg-transparent px-1 py-1.5 text-sm shadow-none focus-visible:ring-0 dark:bg-transparent"
            />
          </div>
          <Button type="submit" size="icon-lg" disabled={busy || !body.trim()} aria-label={t.send} title={t.send} className="size-[42px] flex-none rounded-full bg-[#00A884] text-white hover:bg-[#008F72] disabled:opacity-50">
            <SendHorizontal className="rtl:-scale-x-100" aria-hidden="true" />
          </Button>
        </form>
      ) : (
        <p className="flex-none bg-[#F0F2F5] p-3 text-sm text-subtle dark:bg-[#202C33]">{t.closed}</p>
      )}
      {error ? (
        <p role="alert" className="flex-none px-3 pb-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
