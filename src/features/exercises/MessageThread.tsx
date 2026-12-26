'use client';

import { Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useStickChatToEnd } from '@/features/chat/stick-to-end';
import { submitOnEnter } from '@/features/chat/submit-on-enter';
import { bff, ClientApiError } from '@/features/courses/client-api';
import type { Dictionary } from '@/i18n/get-dictionary';
import { conversationSchema, type Conversation } from './schemas';

const POLL_MS = 5000;

/** One-to-one conversation; polls while the tab is visible. */
export function MessageThread({ t, lang, initial }: { t: Dictionary['inbox']; lang: string; initial: Conversation }) {
  const [data, setData] = useState(initial);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = initial.thread.id;
  useEffect(() => {
    // ponytail: polling; switch to SSE if threads get busy.
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') bff(`/messages/threads/${id}`, conversationSchema).then(setData, () => undefined);
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [id]);
  const scroller = useStickChatToEnd(data.messages.length);
  const time = new Intl.DateTimeFormat(lang, { dateStyle: 'short', timeStyle: 'short' });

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

  return (
    <div className="flex h-[calc(100dvh-14rem)] min-h-80 flex-col rounded-2xl border border-line bg-white shadow-card dark:bg-panel">
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto p-4" aria-live="polite">
        <ul className="flex flex-col gap-2">
          {data.messages.map((m) => (
            <li key={m.id} className={`flex max-w-[80%] flex-col gap-0.5 ${m.mine ? 'self-end items-end' : 'self-start items-start'}`}>
              <p className={`rounded-2xl px-3.5 py-2 text-[14px] whitespace-pre-wrap ${m.mine ? 'bg-brand text-white' : 'bg-field'}`} dir="auto">
                {m.body}
              </p>
              <span className="text-[11px] text-subtle">{time.format(m.createdAt)}</span>
            </li>
          ))}
        </ul>
      </div>
      {data.canWrite ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
          className="flex items-end gap-2 border-t border-line p-2"
        >
          <label className="sr-only" htmlFor="m3-dm">
            {t.writePh}
          </label>
          <Textarea id="m3-dm" value={body} onChange={(e) => setBody(e.target.value)} onKeyDown={(e) => submitOnEnter(e, () => void send())} rows={2} maxLength={4000} placeholder={t.writePh} disabled={busy} className="min-h-0 resize-none rounded-xl" />
          <Button type="submit" disabled={busy || !body.trim()} className="rounded-xl">
            <Send className="rtl:-scale-x-100" aria-hidden="true" />
            {t.send}
          </Button>
        </form>
      ) : (
        <p className="border-t border-line p-3 text-sm text-subtle">{t.closed}</p>
      )}
      {error ? (
        <p role="alert" className="px-3 pb-2 text-sm text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
