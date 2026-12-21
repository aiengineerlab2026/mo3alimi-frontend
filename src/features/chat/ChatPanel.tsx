'use client';

import { CircleAlert, TriangleAlert, UserPlus } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { cn } from 'cn';
import { useCallback, useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import type { Dictionary } from '@/i18n/get-dictionary';
import { Icon } from '@/features/shell/icons';

type Role = 'admin' | 'teacher' | 'student';
interface Msg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  error?: string;
}

const messagesSchema = z.object({
  items: z.array(z.object({ id: z.string(), role: z.enum(['user', 'assistant']), content: z.string(), model: z.string().nullable() })),
});
const createdSchema = z.object({ id: z.string() });
const errorSchema = z.object({ error: z.object({ code: z.string() }) });

/** Parse an SSE byte stream into {event, data} pairs. */
async function* sse(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const event = /^event: (.*)$/m.exec(block)?.[1] ?? 'message';
      const data = /^data: (.*)$/m.exec(block)?.[1];
      if (data) yield { event, data: JSON.parse(data) as unknown };
    }
  }
}

interface Guest {
  limit: number;
  remaining: number;
  signUpHref: string;
  /** Optional label per suggestion, shown on guest prompt cards. */
  tags?: readonly string[];
  t: Dictionary['public'];
}

const GUEST_HISTORY = 11; // + the new message = the backend's max of 12

const TAG_TONES = ['bg-brand-soft text-brand', 'bg-amber-soft text-[#7A4E06]', 'bg-[#E4F4E9] text-[#1C6B3A]'] as const;

export function ChatPanel({ t, role, suggestions = [], guest }: { t: Dictionary['chat']; role: Role | 'guest'; suggestions?: string[]; guest?: Guest }) {
  const params = useSearchParams();
  const router = useRouter();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const [remaining, setRemaining] = useState(guest?.remaining ?? Infinity);
  const outOfQuestions = remaining <= 0;

  const errorText = (code: string) =>
    code === 'AI_NOT_CONFIGURED' ? t.notConfigured : code === 'AI_QUOTA_EXCEEDED' ? t.quota : code === 'GUEST_LIMIT_REACHED' ? t.guestLimit : t.error;

  // ?c=<id> opens a conversation, ?c=new starts fresh, ?q= prefills the composer.
  const c = params.get('c');
  const q = params.get('q');
  useEffect(() => {
    if (!c || c === conversationId) return; // our own ?c=<new id> must not abort the live stream
    abort.current?.abort();
    if (c === 'new' || guest) {
      setConversationId(null);
      setMessages([]);
      return;
    }
    setConversationId(c);
    void fetch(`/api/v1/conversations/${encodeURIComponent(c)}/messages`)
      .then(async (r) => (r.ok ? messagesSchema.parse(await r.json()).items : []))
      .then(setMessages, () => setMessages([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to URL changes
  }, [c]);
  useEffect(() => {
    if (q) setInput(q);
  }, [q]);
  useEffect(() => {
    void end.current?.scrollIntoView({ block: 'end' }); // returns a Promise in newer browsers
  }, [messages]);

  const send = useCallback(
    async (text: string) => {
      const content = text.trim();
      if (!content || busy || outOfQuestions) return;
      setBusy(true);
      setInput('');
      const ctrl = new AbortController();
      abort.current = ctrl;
      const userMsg: Msg = { id: crypto.randomUUID(), role: 'user', content };
      const replyId = crypto.randomUUID();
      setMessages((m) => [...m, userMsg, { id: replyId, role: 'assistant', content: '' }]);
      const patch = (fn: (m: Msg) => Msg) => setMessages((all) => all.map((m) => (m.id === replyId ? fn(m) : m)));

      try {
        let res: Response;
        if (guest) {
          // Guest chat lives only in this tab: the history is sent along and never stored by the server.
          const history = messages.filter((m) => m.content && !m.error).slice(-GUEST_HISTORY).map(({ role, content }) => ({ role, content }));
          res = await fetch('/api/v1/guest/chat', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ messages: [...history, { role: 'user', content }] }),
            signal: ctrl.signal,
          });
        } else {
          let id = conversationId;
          if (!id) {
            const r = await fetch('/api/v1/conversations', { method: 'POST', signal: ctrl.signal });
            if (!r.ok) throw new Error('UNKNOWN');
            id = createdSchema.parse(await r.json()).id;
            setConversationId(id);
            router.replace(`?c=${id}`, { scroll: false });
          }
          res = await fetch(`/api/v1/conversations/${id}/messages`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ content }),
            signal: ctrl.signal,
          });
        }
        if (!res.ok || !res.body) {
          const body = errorSchema.safeParse(await res.json().catch(() => null));
          const code = body.success ? body.data.error.code : res.status === 429 ? 'AI_QUOTA_EXCEEDED' : 'UNKNOWN';
          if (code === 'GUEST_LIMIT_REACHED') setRemaining(0);
          throw new Error(code);
        }
        for await (const { event, data } of sse(res.body)) {
          const d = data as { text?: string; code?: string; remaining?: number };
          if (typeof d.remaining === 'number') setRemaining(d.remaining);
          if (event === 'delta' && d.text) patch((m) => ({ ...m, content: m.content + d.text }));
          else if (event === 'error') patch((m) => ({ ...m, error: d.code ?? 'UNKNOWN' }));
        }
        if (!guest) router.refresh(); // refresh recent conversations in the nav
      } catch (e) {
        if (!ctrl.signal.aborted) patch((m) => ({ ...m, error: e instanceof Error ? e.message : 'UNKNOWN' }));
      } finally {
        setBusy(false);
      }
    },
    [busy, conversationId, router, guest, messages, outOfQuestions],
  );

  const placeholder = guest ? guest.t.placeholder : role === 'teacher' ? t.placeholderTeacher : role === 'student' ? t.placeholderStudent : t.placeholderAdmin;
  const empty = role === 'teacher' ? t.emptyTeacher : role === 'student' ? t.emptyStudent : t.emptyAdmin;
  const label = guest ? guest.t.guide : role === 'student' ? t.tutor : t.assistant;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 overflow-y-auto px-4 py-3" aria-live="polite">
        {messages.length === 0 ? (
          <div className="flex flex-col gap-3 pt-6">
            {guest ? (
              <div className="flex flex-col items-center gap-2.5 pt-3 pb-2 text-center">
                <span className="flex size-16 items-center justify-center rounded-[20px] bg-brand-soft text-brand shadow-card ring-1 ring-brand-line/40">
                  <Icon name="compass" size={28} />
                </span>
                <h1 className="text-[30px] font-semibold tracking-tight">{guest.t.askTitle}</h1>
                <p className="text-[15px] text-subtle">{guest.t.askSub}</p>
              </div>
            ) : (
              <Assistant label={label}>
                <p className="m3-prose text-[15px]">{empty}</p>
              </Assistant>
            )}
            {suggestions.length && guest ? (
              <div className="flex flex-col gap-2.5">
                {suggestions.map((s, i) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setInput(s)}
                    className="flex flex-col items-start gap-2 rounded-[18px] border border-line bg-white p-4 text-start shadow-card transition-[box-shadow,border-color,translate] duration-200 hover:border-brand-line hover:shadow-lift motion-safe:hover:-translate-y-0.5 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    {guest.tags?.[i] ? <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${TAG_TONES[i % TAG_TONES.length]}`}>{guest.tags[i]}</span> : null}
                    <span className="text-[15px] leading-[1.45]">{s}</span>
                  </button>
                ))}
              </div>
            ) : suggestions.length ? (
              <div className="flex flex-wrap gap-2 ps-9">
                {suggestions.map((s) => (
                  <Button
                    key={s}
                    type="button"
                    variant="outline"
                    onClick={() => setInput(s)}
                    className="h-auto max-w-full rounded-full px-3 py-1.5 text-start text-sm font-normal whitespace-normal text-ink-muted hover:border-brand-line hover:bg-brand-soft"
                  >
                    {s}
                  </Button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
        <div className="flex flex-col gap-4">
          {messages.map((m) =>
            m.role === 'user' ? (
              <p key={m.id} className="m3-prose max-w-[85%] self-end whitespace-pre-wrap rounded-[16px_16px_4px_16px] bg-line-soft px-3.5 py-2.5 text-[15px] rtl:rounded-[16px_16px_16px_4px]">
                {m.content}
              </p>
            ) : (
              <Assistant key={m.id} label={label}>
                {/* Model output is rendered as plain text: never as HTML. */}
                {m.content ? <p className="m3-prose text-[15px] whitespace-pre-wrap">{m.content}</p> : null}
                {!m.content && !m.error ? <Dots label={t.thinking} /> : null}
                {m.error ? (
                  <Alert className="border-amber/30 bg-amber-soft">
                    <AlertDescription className="text-alert">{errorText(m.error)}</AlertDescription>
                  </Alert>
                ) : null}
              </Assistant>
            ),
          )}
        </div>
        <div ref={end} />
      </div>

      {guest ? (
        // One-line quota warning: amber while questions remain, red once they're used up.
        <div
          className={cn(
            'mx-3 flex items-center gap-2.5 rounded-2xl border px-3 py-2 text-[13px] whitespace-nowrap shadow-card',
            outOfQuestions ? 'border-danger/25 bg-danger-soft text-danger' : 'border-amber/40 bg-amber-soft text-[#7A4E06]',
          )}
        >
          <span className={cn('flex size-7 flex-none items-center justify-center rounded-full', outOfQuestions ? 'bg-danger/10' : 'bg-amber/20')}>
            {outOfQuestions ? <CircleAlert className="size-4" aria-hidden="true" /> : <TriangleAlert className="size-4" aria-hidden="true" />}
          </span>
          <span role="status" className="min-w-0 truncate font-semibold">
            {outOfQuestions ? guest.t.noneLeft : guest.t.left.replace('{n}', String(remaining)).replace('{limit}', String(guest.limit))}
          </span>
          <span aria-hidden="true" className="hidden flex-none gap-1 sm:flex">
            {Array.from({ length: guest.limit }, (_, i) => (
              <span key={i} className={cn('size-1.5 rounded-full', i < remaining ? 'bg-amber' : 'bg-alert/20')} />
            ))}
          </span>
          <a
            href={guest.signUpHref}
            title={guest.t.notSaved}
            className="ms-auto flex h-8 flex-none items-center gap-1.5 rounded-full bg-white px-3 font-medium text-brand shadow-card hover:bg-brand-soft focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <UserPlus className="size-3.5" aria-hidden="true" />
            {outOfQuestions ? guest.t.createAccount : guest.t.saveChat}
          </a>
        </div>
      ) : null}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
        // The whole box acts as the input: clicks on its padding focus the textarea, and it carries the focus ring.
        onMouseDown={(e) => {
          if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.composerPad !== undefined) {
            e.preventDefault();
            composer.current?.focus();
          }
        }}
        className="m-3 mt-1 cursor-text rounded-[18px] border-[1.5px] border-input bg-white p-2 shadow-[0_12px_30px_-20px_rgba(36,86,214,.5)] transition-shadow focus-within:border-brand focus-within:ring-3 focus-within:ring-ring/30"
      >
        <label className="sr-only" htmlFor="m3-composer">
          {placeholder}
        </label>
        <Textarea
          id="m3-composer"
          ref={composer}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void send(input);
            }
          }}
          rows={2}
          maxLength={guest ? 2000 : 8000}
          disabled={outOfQuestions}
          placeholder={placeholder}
          className="max-h-[400px] min-h-0 resize-none overflow-y-auto border-0 bg-transparent px-2 py-1 text-[15px] shadow-none outline-none placeholder:text-subtle focus-visible:border-0 focus-visible:ring-0 focus-visible:outline-none dark:bg-transparent"
        />
        <div data-composer-pad className="flex justify-end">
          {busy ? (
            <Button type="button" variant="secondary" onClick={() => abort.current?.abort()} className="h-9 rounded-full bg-amber-soft px-3 text-alert hover:bg-amber-soft/80">
              <Icon name="stop" size={14} />
              {t.stop}
            </Button>
          ) : (
            <Button type="submit" size="icon-lg" disabled={!input.trim() || outOfQuestions} aria-label={t.send} className="rounded-full disabled:opacity-40">
              <Icon name="send" size={18} />
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}

function Assistant({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-2">
      <Avatar className="mt-0.5 size-7 rounded-lg after:rounded-lg">
        <AvatarFallback className="rounded-lg bg-brand text-white">
          <Icon name="spark" size={15} />
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="mb-1 text-sm font-semibold">{label}</p>
        {children}
      </div>
    </div>
  );
}

function Dots({ label }: { label: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-1 py-2" aria-label={label}>
      {['', '[animation-delay:150ms]', '[animation-delay:300ms]'].map((d) => (
        <span key={d} className={`m3-dot size-1.5 rounded-full bg-amber ${d}`} />
      ))}
    </span>
  );
}
