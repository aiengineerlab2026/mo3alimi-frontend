'use client';

import { BookOpen, Check, ChevronDown, CircleAlert, CircleHelp, FileImage, ImageOff, ListChecks, Loader2, Paperclip, Pause, Pencil, Play, Plus, Send, SkipForward, Sparkles, TriangleAlert, Trash2, UserPlus, Volume2, VolumeX, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { cn } from 'cn';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { z } from 'zod';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Logo } from '@/components/brand/Logo';
import type { Dictionary } from '@/i18n/get-dictionary';
import { Icon } from '@/features/shell/icons';
import { PreviewPills } from '@/features/shell/PreviewPills';
import { useCourseSectionsOffer } from '@/features/shell/course-sections-offer';
import { useSectionPartsOffer } from '@/features/shell/section-parts-offer';
import { ThinkingStatus } from '@/features/chat/ThinkingStatus';
import { useStickChatToEnd } from '@/features/chat/stick-to-end';
import { submitOnEnter } from '@/features/chat/submit-on-enter';
import { Markdown, ReadingLine } from '@/features/courses/Markdown';
import { readingOffset, spokenFromShown, wordEnd } from '@/features/courses/lesson-text';
import { cueAt, endCompanionNarration, playCompanion, setCompanionHighlight } from '@/features/courses/companion-view';
import { useBasicArabicVoice, useNarrator } from '@/features/courses/narration';
import { SectionAudienceFields } from '@/features/courses/AudienceFields';
import { isImageKind, type DiagramCue, type DiagramFocus, type PartVisual } from '@/features/courses/types';

type Role = 'admin' | 'teacher' | 'student';
export type SectionChatTool = 'settings' | 'assessment' | 'pickSection' | null;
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
  t: Dictionary['public'];
}

/** A task card on the teacher's empty chat: opens a page or prefills the composer. */
export interface ChatSuggestion {
  title: string;
  sub: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: string;
  href?: string;
  prompt?: string;
}

const noop = () => () => {};
/** Local hour on the client; null on the server so the greeting never mismatches during hydration. */
const useHour = () => useSyncExternalStore(noop, () => new Date().getHours(), () => null);

/** Most files one chat message can carry. */
const MAX_CHAT_FILES = 5;
/** Per-file cap for answer attachments (1 MB). */
const MAX_ANSWER_FILE = 1024 * 1024;

const GUEST_HISTORY = 11; // + the new message = the backend's max of 12

export function ChatPanel({
  t,
  role,
  guest,
  extraPills,
  actions,
  intro,
  welcome,
  sectionTool = null,
  onSectionTool,
}: {
  t: Dictionary['chat'];
  role: Role | 'guest';
  guest?: Guest;
  extraPills?: { label: string; onClick: () => void }[];
  /** Replaces the pills above the composer (the section action card while editing a section). */
  actions?: React.ReactNode;
  /** An assistant message shown first (e.g. the create-course form); hides the empty state. */
  intro?: React.ReactNode;
  /** Teacher empty state: greeting plus task cards. */
  welcome?: { name: string; suggestions: ChatSuggestion[] };
  sectionTool?: SectionChatTool;
  onSectionTool?: (tool: SectionChatTool) => void;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [fileNote, setFileNote] = useState<string | null>(null);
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
  const scroller = useStickChatToEnd(messages.length);

  const send = useCallback(
    async (text: string) => {
      const names = files.map((f) => f.name.replace(/[{}\n]/g, '')).filter(Boolean);
      const content = [text.trim(), names.length ? `${t.attached}: ${names.join(', ')}` : ''].filter(Boolean).join('\n');
      if (!content || busy || outOfQuestions) return;
      setBusy(true);
      setInput('');
      setFiles([]);
      setFileNote(null);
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
        if (!guest) router.refresh();
      } catch (e) {
        if (!ctrl.signal.aborted) patch((m) => ({ ...m, error: e instanceof Error ? e.message : 'UNKNOWN' }));
      } finally {
        setBusy(false);
      }
    },
    [busy, conversationId, router, guest, messages, outOfQuestions, files, t.attached],
  );

  const placeholder = guest ? guest.t.placeholder : role === 'teacher' ? t.placeholderTeacher : role === 'student' ? t.placeholderStudent : t.placeholderAdmin;
  const empty = role === 'student' ? t.emptyStudent : t.emptyAdmin;
  const label = guest ? guest.t.guide : role === 'student' ? t.tutor : t.assistant;
  const sectionParts = useSectionPartsOffer();
  const courseSections = useCourseSectionsOffer();
  const quiet = messages.length === 0 && !sectionParts?.parts.length && !sectionTool && !intro;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-none items-center px-4 pt-3 pb-1">
        <Logo size="sm" iconOnly />
      </header>
      <div ref={scroller} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-3 pb-8" aria-live="polite">
        <div className="flex min-h-full flex-1 flex-col">
          {quiet && role === 'teacher' && !guest ? (
          welcome ? (
            <TeacherWelcome
              t={t}
              welcome={welcome}
              onPrompt={(text) => {
                setInput(text);
                composer.current?.focus();
              }}
            />
          ) : (
            <div className="flex min-h-0 flex-1 items-center justify-center">
              <div className="flex items-center gap-3">
                <Logo size="lg" iconOnly />
                <h1 className="text-2xl font-semibold tracking-tight text-pretty">{t.welcome}</h1>
              </div>
            </div>
          )
        ) : null}
        {quiet && (guest || (role !== 'teacher' && role !== 'guest')) ? (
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
          </div>
        ) : null}
        {intro ? (
          <div className="mb-4">
            <Assistant label={label}>{intro}</Assistant>
          </div>
        ) : null}
        {sectionParts?.parts.length ? <SectionPartMessages offer={sectionParts} saveLabel={t.save} cancelLabel={t.cancel} /> : null}
        {sectionTool === 'pickSection' && courseSections ? (
          <SectionPickForm offer={courseSections} cancelLabel={t.cancel} onClose={() => onSectionTool?.(null)} />
        ) : null}
        {sectionParts && sectionTool && sectionTool !== 'pickSection' ? (
          <SectionToolForm
            key={sectionTool}
            offer={sectionParts}
            tool={sectionTool}
            saveLabel={t.save}
            cancelLabel={t.cancel}
            onClose={() => onSectionTool?.(null)}
          />
        ) : null}
        <div className="flex flex-col gap-4">
          {messages.map((m) =>
            m.role === 'user' ? (
              <p key={m.id} className="m3-prose max-w-[85%] self-end whitespace-pre-wrap rounded-[16px_16px_4px_16px] bg-line-soft px-3.5 py-2.5 text-[15px] rtl:rounded-[16px_16px_16px_4px]">
                {m.content}
              </p>
            ) : !m.content && !m.error ? (
              <ThinkingStatus key={m.id} label={t.thinking} />
            ) : (
              <Assistant key={m.id} label={label}>
                {/* Model output is rendered as plain text: never as HTML. */}
                {m.content ? <p className="m3-prose text-[15px] whitespace-pre-wrap">{m.content}</p> : null}
                {m.error ? (
                  <Alert className="border-amber/30 bg-amber-soft">
                    <AlertDescription className="text-alert">{errorText(m.error)}</AlertDescription>
                  </Alert>
                ) : null}
              </Assistant>
            ),
          )}
        </div>
        </div>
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
            className="ms-auto flex h-8 flex-none items-center gap-1.5 rounded-full bg-panel px-3 font-medium text-brand shadow-card hover:bg-brand-soft focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <UserPlus className="size-3.5" aria-hidden="true" />
            {outOfQuestions ? guest.t.createAccount : guest.t.saveChat}
          </a>
        </div>
      ) : null}

      {actions ?? <PreviewPills extras={extraPills} />}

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
        className="m-3 mt-1 flex cursor-text flex-col gap-2 rounded-[20px] border-[1.5px] border-input bg-panel px-3.5 py-3 transition-shadow focus-within:border-brand focus-within:ring-3 focus-within:ring-ring/30"
      >
        <label className="sr-only" htmlFor="m3-composer">
          {placeholder}
        </label>
        {files.length ? (
          <ul className="flex flex-wrap gap-1.5">
            {files.map((f, i) => (
              <li key={`${f.name}-${i}`} className="flex h-7 max-w-full items-center gap-1 rounded-full bg-brand-soft ps-2.5 pe-1 text-xs text-brand">
                <Paperclip className="size-3 flex-none" aria-hidden="true" />
                <span className="min-w-0 truncate">{f.name}</span>
                <Button variant="ghost"
                  type="button"
                  className="flex size-5 flex-none items-center justify-center rounded-full hover:bg-white/60 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none dark:hover:bg-white/10"
                  aria-label={t.removeFile.replace('{name}', f.name)}
                  title={t.removeFile.replace('{name}', f.name)}
                  onClick={() => {
                    setFiles((all) => all.filter((_, j) => j !== i));
                    setFileNote(null);
                  }}
                >
                  <X className="size-3" aria-hidden="true" />
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
        {fileNote ? (
          <p role="status" className="text-xs text-alert">
            {fileNote}
          </p>
        ) : null}
        {/* Timeline composer: attach · text · send on one row; the text grows up to 400px. */}
        <div data-composer-pad className="flex items-end gap-2.5">
          {guest ? null : (
            <>
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.docx,.pptx,.txt"
                multiple
                className="sr-only"
                onChange={(e) => {
                  // Copy first: the FileList is live and empties when the input is reset below.
                  const picked = Array.from(e.target.files ?? []);
                  e.target.value = '';
                  if (!picked.length) return;
                  const ok = /\.(pdf|docx|pptx|txt)$/i;
                  const fits = picked.filter((f) => ok.test(f.name) && f.size <= 20 * 1024 * 1024);
                  const kept = [...files, ...fits].slice(0, MAX_CHAT_FILES);
                  const skipped = picked.find((f) => !kept.includes(f));
                  setFiles(kept);
                  setFileNote(skipped ? t.fileSkipped.replace('{name}', skipped.name) : null);
                }}
              />
              <Button variant="ghost"
                type="button"
                disabled={outOfQuestions || busy}
                onClick={() => fileRef.current?.click()}
                aria-label={t.attach}
                title={t.attach}
                className="flex size-9 flex-none items-center justify-center rounded-[10px] bg-field text-ink-muted hover:bg-line-soft hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
              >
                <Paperclip className="size-[18px]" aria-hidden="true" />
              </Button>
            </>
          )}
          <Textarea
            id="m3-composer"
            ref={composer}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => submitOnEnter(e, () => void send(input))}
            enterKeyHint="send"
            rows={1}
            maxLength={guest ? 2000 : 8000}
            disabled={outOfQuestions}
            placeholder={placeholder}
            className="max-h-[400px] min-h-9 flex-1 resize-none overflow-y-auto rounded-none border-0 bg-transparent px-0 py-[7px] text-[15px] leading-[22px] shadow-none outline-none placeholder:text-subtle focus-visible:border-0 focus-visible:ring-0 focus-visible:outline-none disabled:bg-transparent disabled:opacity-100 dark:bg-transparent dark:disabled:bg-transparent"
          />
          {busy ? (
            <Button type="button" variant="secondary" onClick={() => abort.current?.abort()} className="h-9 flex-none rounded-full bg-amber-soft px-3 text-alert hover:bg-amber-soft/80">
              <Icon name="stop" size={14} />
              {t.stop}
            </Button>
          ) : (
            <Button type="submit" size="icon" disabled={(!input.trim() && !files.length) || outOfQuestions} aria-label={t.send} className="size-9 flex-none rounded-full disabled:opacity-40">
              <Icon name="send" size={18} />
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}

function SectionPartMessages({ offer, saveLabel, cancelLabel }: { offer: NonNullable<ReturnType<typeof useSectionPartsOffer>>; saveLabel: string; cancelLabel: string }) {
  const { get, supported, serverFailed, deviceVoice, chooseDeviceVoice } = useNarrator(offer.speechUrl);
  const basicArabicVoice = useBasicArabicVoice() && offer.lang === 'ar' && deviceVoice;
  const [editing, setEditing] = useState<number | null>(null);
  // Parts start open; this holds the ones the teacher collapsed.
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (key: string) =>
    setCollapsed((cur) => {
      const next = new Set(cur);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const [draft, setDraft] = useState({ title: '', content: '', question: '', attachmentRequired: false, diagramId: '', nodes: [] as string[] });
  // Preview-only answer boxes on question parts (key → answer). Local practice: never sent or saved.
  const [answers, setAnswers] = useState<Readonly<Record<string, string>>>({});
  const setAnswer = (key: string, v: string | null) =>
    setAnswers((cur) => {
      const next = { ...cur };
      if (v === null) delete next[key];
      else next[key] = v;
      return next;
    });
  // Preview attachments (key → files). Same rule as student answers: max 1 MB per file. Never uploaded.
  const [files, setFiles] = useState<Readonly<Record<string, { list: File[]; error: string | null }>>>({});
  const addFiles = (key: string, picked: FileList | null) => {
    const all = Array.from(picked ?? []);
    const big = all.find((f) => f.size > MAX_ANSWER_FILE);
    setFiles((cur) => ({
      ...cur,
      [key]: { list: [...(cur[key]?.list ?? []), ...all.filter((f) => f.size <= MAX_ANSWER_FILE)].slice(0, 5), error: big ? offer.labels.fileTooBig.replace('{name}', big.name) : null },
    }));
  };
  const dropFile = (key: string, i: number) =>
    setFiles((cur) => ({ ...cur, [key]: { list: (cur[key]?.list ?? []).filter((_, j) => j !== i), error: null } }));
  // Lesson turns sent to the tutor (part key → answer; null = skipped), its feedback and the parts it adapted.
  const [submitted, setSubmitted] = useState<Readonly<Record<string, string | null>>>({});
  const [feedback, setFeedback] = useState<Readonly<Record<string, { verdict: keyof typeof offer.labels.verdict; text: string } | 'pending' | 'error'>>>({});
  const [adapted, setAdapted] = useState<Readonly<Record<string, { content: string; spoken: string; sig: string; cues?: DiagramCue[] }>>>({});
  const [adapting, setAdapting] = useState<string | null>(null);
  const history = (i: number) => offer.parts.slice(0, i).flatMap((q, j) => (q.key in submitted ? [{ part: j, answer: submitted[q.key] ?? null }] : []));
  const forget = (key: string) => {
    const drop = <V,>(cur: Readonly<Record<string, V>>) => Object.fromEntries(Object.entries(cur).filter(([k]) => k !== key));
    setSubmitted(drop);
    setFeedback(drop);
  };
  // `key` is a part key, or `<part key>#fb` while its feedback is spoken.
  const [playing, setPlaying] = useState<{ key: string; chars: number; text: string } | null>(null);
  const [paused, setPaused] = useState(false);
  const token = useRef(0);
  const partKeys = offer.parts.map((p) => p.key).join('\0');
  const stopSpeech = useCallback(() => {
    token.current += 1;
    get()?.stop();
    setPlaying(null);
    setPaused(false);
  }, [get]);
  useEffect(() => () => stopSpeech(), [partKeys, stopSpeech]);
  const startEdit = (i: number) => {
    const p = offer.parts[i];
    if (!p) return;
    stopSpeech();
    setDraft({
      title: p.title,
      content: p.content,
      question: p.question ?? '',
      attachmentRequired: p.attachmentRequired,
      diagramId: p.diagramFocus?.diagramId ?? '',
      nodes: p.diagramFocus?.nodes ?? [],
    });
    setEditing(i);
  };
  const preview = (i: number) => {
    const p = offer.parts[i];
    if (!p?.spoken.trim()) return;
    const n = get();
    if (playing?.key === p.key && !paused) {
      n?.pause();
      setPaused(true);
      return;
    }
    if (playing?.key === p.key && paused) {
      n?.resume();
      setPaused(false);
      return;
    }
    if (p.tone !== 'content' && answers[p.key] === undefined) setAnswer(p.key, '');
    // Parts that build on earlier answers (or still hold legacy {{pN}} slots) are rewritten by the tutor first.
    const hist = history(i);
    const needs = p.legacySlots || p.usesAnswers.some((n) => hist.some((h) => h.part === n - 1));
    if (!needs) return play(p.key, p.spoken, p.visuals, p.diagramFocus);
    const sig = JSON.stringify(hist);
    const cached = adapted[p.key];
    if (cached?.sig === sig) return play(p.key, cached.spoken, p.visuals, p.diagramFocus, cached.cues);
    stopSpeech();
    const my = token.current;
    setAdapting(p.key);
    offer
      .tutor({ task: 'adapt', part: i, history: hist })
      .then(
        (turn) => {
          if (turn.task !== 'adapt') return;
          const spoken = spokenFromShown(turn.content, p.question);
          const cues = turn.task === 'adapt' ? turn.cues : undefined;
          setAdapted((cur) => ({ ...cur, [p.key]: { content: turn.content, spoken, sig, cues } }));
          if (token.current === my) play(p.key, spoken, p.visuals, p.diagramFocus, cues);
        },
        // ponytail: adaptation is an enhancement; on failure the part plays as written.
        () => {
          if (token.current === my) play(p.key, p.spoken, p.visuals, p.diagramFocus);
        },
      )
      .finally(() => setAdapting(null));
  };
  const play = (key: string, text: string, visuals: PartVisual[], focus: DiagramFocus | null = null, cues?: DiagramCue[]) => {
    const n = get();
    const my = ++token.current;
    const fallback = { nodes: focus?.nodes ?? [], edges: focus?.edges ?? [] };
    const activeCues = cues ?? focus?.cues;
    setPaused(false);
    setPlaying({ key, chars: 0, text });
    playCompanion({ diagrams: offer.diagrams, focus, visuals, highlight: cueAt(activeCues, 0, fallback) });
    if (!n?.supported || !text.trim()) {
      setPlaying(null);
      return;
    }
    void n
      .speak(text, {
        lang: offer.lang,
        rate: 1,
        onWord: (ci) => {
          if (token.current !== my) return;
          const chars = wordEnd(text, ci);
          setPlaying({ key, chars, text });
          setCompanionHighlight(cueAt(activeCues, chars, fallback));
        },
      })
      .then(() => {
        if (token.current !== my) return;
        setPlaying(null);
        setPaused(false);
        endCompanionNarration();
      });
  };
  // Check (answer) or Skip (null): the tutor explains, corrects misconceptions, then the lesson goes on.
  const check = (i: number, answer: string | null) => {
    const p = offer.parts[i];
    if (!p) return;
    stopSpeech();
    setFeedback((cur) => ({ ...cur, [p.key]: 'pending' }));
    offer.tutor({ task: 'feedback', part: i, answer, history: history(i) }).then(
      (turn) => {
        if (turn.task !== 'feedback') return;
        setSubmitted((cur) => ({ ...cur, [p.key]: answer }));
        setFeedback((cur) => ({ ...cur, [p.key]: { verdict: turn.verdict, text: turn.feedback } }));
        play(`${p.key}#fb`, spokenFromShown(turn.feedback), p.visuals, p.diagramFocus);
      },
      () => setFeedback((cur) => ({ ...cur, [p.key]: 'error' })),
    );
  };
  const save = async () => {
    if (editing == null) return;
    const p = offer.parts[editing];
    const diagram = offer.diagrams.find((d) => d.id === draft.diagramId);
    const diagramFocus: DiagramFocus | null = diagram
      ? { diagramId: diagram.id, nodes: draft.nodes.filter((id) => diagram.nodes.some((n) => n.id === id)), edges: p?.diagramFocus?.edges ?? [], cues: p?.diagramFocus?.cues ?? [] }
      : null;
    await offer.save(editing, {
      title: draft.title.trim().slice(0, 200),
      content: draft.content.slice(0, 6000),
      question: p?.question !== null ? draft.question.slice(0, 2000) : null,
      attachmentRequired: p?.tone !== 'content' && draft.attachmentRequired,
      diagramFocus,
    });
    setEditing(null);
  };
  const iconBtn = 'flex size-8 items-center justify-center rounded-lg focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4';
  return (
    <div className="mb-4 flex flex-col gap-3.5">
      {offer.acceptDraft ? (
        <div className="flex gap-2.5">
          <span className="flex size-7 flex-none items-center justify-center rounded-[9px] bg-amber-soft text-[#7A4E06]">
            <Sparkles className="size-4" aria-hidden="true" />
          </span>
          <p className="mt-0.5 text-[15px] leading-relaxed text-ink-muted">{offer.labels.draftIntro.replace('{n}', String(offer.parts.length))}</p>
        </div>
      ) : null}
      {offer.unusedVisuals.length ? (
        <p role="note" className="flex gap-2 rounded-xl border border-amber/40 bg-amber-soft px-3 py-2 text-[13px] leading-relaxed text-[#7A4E06]">
          <ImageOff className="mt-0.5 size-4 flex-none" aria-hidden="true" />
          {offer.labels.unusedVisuals.replace('{names}', offer.unusedVisuals.join('، '))}
        </p>
      ) : null}
      {serverFailed && offer.lang === 'ar' ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 rounded-xl border border-amber/40 bg-amber-soft px-3 py-2 text-[13px] leading-relaxed text-[#7A4E06]">
          <VolumeX className="size-4 flex-none" aria-hidden="true" />
          <span className="flex-1">{offer.labels.voiceUnavailable}</span>
          <Button type="button" size="sm" variant="outline" onClick={chooseDeviceVoice} className="rounded-lg">
            <Volume2 aria-hidden="true" />
            {offer.labels.useDeviceVoice}
          </Button>
        </div>
      ) : null}
      {basicArabicVoice ? (
        <p role="note" className="flex gap-2 rounded-xl border border-amber/40 bg-amber-soft px-3 py-2 text-[13px] leading-relaxed text-[#7A4E06]">
          <Volume2 className="mt-0.5 size-4 flex-none" aria-hidden="true" />
          {offer.labels.arVoiceHint}
        </p>
      ) : null}
      {/* Tinted blocks: the whole part sits on its type colour; the content is on a white inner card. */}
      <ol className="flex flex-col gap-3.5">
      {offer.parts.map((p, i) => {
        const isThis = playing?.key === p.key;
        const previewLabel = isThis ? (paused ? offer.labels.resume : offer.labels.pause) : offer.labels.preview;
        // Playing, editing or an answer box keeps a part open.
        const open = !collapsed.has(p.key) || isThis || editing === i || answers[p.key] !== undefined;
        const tone = TONES[p.tone];
        const ToneIcon = tone.icon;
        const answer = answers[p.key];
        const fb = feedback[p.key];
        const shown = adapted[p.key]?.content ?? p.content;
        // Spoken script is the shown content + question, so the highlight stays on those words.
        const read = isThis && playing ? readingOffset(playing.text, playing.chars, p.question ? `${shown}\n\n${p.question}` : shown) : null;
        return (
          <li key={p.key} className={cn('flex flex-col gap-2.5 rounded-[18px] p-3', tone.block)}>
            <div className="flex items-center gap-2 px-1">
              <span className={cn('inline-flex h-6 flex-none items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-white', tone.pill)}>
                <ToneIcon className="size-3.5" aria-hidden="true" />
                {p.typeLabel}
              </span>
              <span className={cn('min-w-0 truncate text-[13px] font-semibold', tone.text)}>
                {offer.labels.partOf.replace('{n}', String(i + 1)).replace('{total}', String(offer.parts.length))}
              </span>
              <span className="flex-1" />
              {editing === i ? null : (
                <span className="flex flex-none gap-0.5">
                  <Button variant="ghost"
                    type="button"
                    disabled={offer.busy || !supported || !p.spoken.trim() || adapting === p.key}
                    aria-pressed={isThis && !paused}
                    aria-label={previewLabel}
                    title={previewLabel}
                    onClick={() => preview(i)}
                    className={cn(iconBtn, 'text-ink-muted hover:bg-white/70')}
                  >
                    {adapting === p.key ? <Loader2 className="animate-spin" aria-hidden="true" /> : isThis && !paused ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
                  </Button>
                  <Button variant="ghost" type="button" disabled={offer.busy} aria-label={offer.labels.edit} title={offer.labels.edit} onClick={() => startEdit(i)} className={cn(iconBtn, 'text-ink-muted hover:bg-white/70')}>
                    <Pencil aria-hidden="true" />
                  </Button>
                  <Button variant="ghost"
                    type="button"
                    disabled={offer.busy}
                    aria-label={offer.labels.delete}
                    title={offer.labels.delete}
                    onClick={() => {
                      stopSpeech();
                      void offer.remove(i);
                    }}
                    className={cn(iconBtn, 'text-danger hover:bg-white/70')}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </span>
              )}
            </div>
            <div className="flex flex-col gap-2.5 rounded-xl bg-white px-4 py-3.5 dark:bg-panel">
          {editing === i ? (
            <form
              className="flex flex-col gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
              <div className="flex flex-col gap-1">
                <Label htmlFor={`part-${p.key}-title`}>{offer.labels.title}</Label>
                <Input id={`part-${p.key}-title`} value={draft.title} maxLength={200} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} className="rounded-xl" />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor={`part-${p.key}-content`}>{offer.labels.content}</Label>
                <Textarea id={`part-${p.key}-content`} rows={6} value={draft.content} maxLength={6000} onChange={(e) => setDraft((d) => ({ ...d, content: e.target.value }))} className="min-h-32 rounded-xl" />
              </div>
              {p.question !== null ? (
                <div className="flex flex-col gap-1">
                  <Label htmlFor={`part-${p.key}-question`}>{offer.labels.question}</Label>
                  <Textarea id={`part-${p.key}-question`} rows={3} value={draft.question} maxLength={2000} onChange={(e) => setDraft((d) => ({ ...d, question: e.target.value }))} className="rounded-xl" />
                </div>
              ) : null}
              {p.tone !== 'content' ? (
                <label className="flex items-center gap-2 text-sm">
                  {/* Native checkbox: Base UI's renders an inline style the nonce CSP blocks. */}
                  <input
                    type="checkbox"
                    checked={draft.attachmentRequired}
                    onChange={(e) => setDraft((d) => ({ ...d, attachmentRequired: e.target.checked }))}
                    className="size-4 accent-brand"
                  />
                  {offer.labels.requireAttachment}
                </label>
              ) : null}
              {offer.diagrams.length ? (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`part-${p.key}-diagram`}>{offer.coursesT.material.focus}</Label>
                  <select
                    id={`part-${p.key}-diagram`}
                    value={draft.diagramId}
                    onChange={(e) => setDraft((d) => ({ ...d, diagramId: e.target.value, nodes: [] }))}
                    className="h-9 rounded-xl border border-line bg-field px-2.5 text-sm"
                  >
                    <option value="">{offer.coursesT.material.none}</option>
                    {offer.diagrams.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.title}
                      </option>
                    ))}
                  </select>
                  {draft.diagramId
                    ? offer.diagrams
                        .find((d) => d.id === draft.diagramId)
                        ?.nodes.map((n) => (
                          <label key={n.id} className="flex items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              checked={draft.nodes.includes(n.id)}
                              onChange={(e) =>
                                setDraft((d) => ({
                                  ...d,
                                  nodes: e.target.checked ? [...d.nodes, n.id] : d.nodes.filter((id) => id !== n.id),
                                }))
                              }
                              className="size-4 accent-brand"
                            />
                            <span dir="auto">{n.label}</span>
                          </label>
                        ))
                    : null}
                </div>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <Button type="submit" size="sm" disabled={offer.busy || !draft.title.trim() || !draft.content.trim()} className="rounded-xl">
                  {saveLabel}
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)} className="rounded-xl">
                  {cancelLabel}
                </Button>
              </div>
            </form>
          ) : (
            <>
              {/* The title toggles the part's body. */}
              <Button variant="ghost"
                type="button"
                aria-expanded={open}
                aria-controls={`part-${p.key}-body`}
                onClick={() => toggle(p.key)}
                className="-m-1 flex h-auto items-start justify-start gap-2 rounded-lg p-1 text-start whitespace-normal hover:bg-surface focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                <span className="min-w-0 flex-1 text-[17px] font-semibold break-words">{p.title}</span>
                <ChevronDown className={cn('mt-1 size-4 flex-none text-subtle transition-transform', open && 'rotate-180')} aria-hidden="true" />
              </Button>
              {open ? (
                <div id={`part-${p.key}-body`} className="flex flex-col gap-2.5">
                  {adapting === p.key ? (
                    <p role="status" className="flex items-center gap-1.5 text-[13px] text-ink-muted">
                      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                      {offer.labels.adapting}
                    </p>
                  ) : null}
                  {/* While spoken, the formatted text stays and the block being read is highlighted. */}
                  {shown ? <Markdown readingAt={read != null && read <= shown.length ? read : undefined}>{shown}</Markdown> : null}
                  {p.question ? (
                    <ReadingLine active={read != null && read > shown.length} className={cn('font-medium break-words', read != null && read > shown.length && 'rounded-md bg-brand-soft text-brand-strong')}>
                      {p.question}
                    </ReadingLine>
                  ) : null}
                  {p.visuals.map((v) => (
                    <p key={`${v.documentId}:${v.unit}`} className="flex flex-col gap-0.5 rounded-lg bg-surface px-2.5 py-1.5 text-[13px]">
                      <span className="flex min-w-0 items-center gap-1.5 font-medium">
                        <FileImage className="size-3.5 flex-none" aria-hidden="true" />
                        <span className="flex-none">{offer.labels.companionTitle}:</span>
                        <span className="truncate" dir="auto">
                          {v.fileName}
                        </span>
                        {isImageKind(v.kind) ? null : (
                          <span className="flex-none text-subtle">
                            · {offer.labels.unitNames[v.kind]} {v.unit}
                          </span>
                        )}
                      </span>
                      {v.caption ? (
                        <span className="block text-subtle break-words" dir="auto">
                          {v.caption}
                        </span>
                      ) : null}
                    </p>
                  ))}
                  {p.attachmentRequired ? (
                    <p className={cn('flex items-center gap-1.5 text-[13px] font-medium', tone.text)}>
                      <Paperclip className="size-3.5 flex-none" aria-hidden="true" />
                      {offer.labels.attachmentNote}
                    </p>
                  ) : null}
                  {p.options?.length ? (
                    <ul className="flex flex-col gap-1.5">
                      {p.options.map((o, j) => {
                        const correct = o.id === p.correctOptionId;
                        const text = (
                          <>
                            {correct ? <Check className={cn('size-4 flex-none', tone.text)} aria-label={offer.labels.correct} /> : <span className="w-4 flex-none" aria-hidden="true" />}
                            <span className="min-w-0 flex-1">
                              {String.fromCharCode(65 + j)} · {o.text}
                            </span>
                          </>
                        );
                        const row = cn('flex items-center gap-2.5 rounded-[10px] border-[1.5px] px-3 py-2 text-sm break-words', correct ? tone.correct : 'border-line bg-white dark:bg-panel');
                        return (
                          <li key={o.id}>
                            {answer !== undefined ? (
                              <label className={cn(row, 'cursor-pointer has-[:checked]:ring-2 has-[:checked]:ring-ring/60 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50')}>
                                <input
                                  type="radio"
                                  name={`answer-${p.key}`}
                                  value={o.id}
                                  checked={answer === o.id}
                                  onChange={() => setAnswer(p.key, o.id)}
                                  className="size-4 flex-none accent-brand"
                                />
                                {text}
                              </label>
                            ) : (
                              <div className={row}>{text}</div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                  {answer !== undefined ? (
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center gap-2">
                        {p.options?.length ? (
                          <span className="flex-1 text-[13px] font-medium text-ink-muted">{offer.labels.yourAnswer}</span>
                        ) : (
                          <Label htmlFor={`answer-${p.key}`} className="flex-1 text-[13px] text-ink-muted">
                            {offer.labels.yourAnswer}
                          </Label>
                        )}
                        <Button variant="ghost"
                          type="button"
                          aria-label={offer.labels.removeAnswer}
                          title={offer.labels.removeAnswer}
                          onClick={() => {
                            setAnswer(p.key, null);
                            forget(p.key);
                            setFiles((cur) => {
                              const next = { ...cur };
                              delete next[p.key];
                              return next;
                            });
                          }}
                          className={cn(iconBtn, 'size-7 text-ink-muted hover:bg-surface')}
                        >
                          <X aria-hidden="true" />
                        </Button>
                      </div>
                      {p.options?.length ? null : (
                        <Textarea
                          id={`answer-${p.key}`}
                          rows={2}
                          maxLength={2000}
                          value={answer}
                          placeholder={offer.labels.answerPh}
                          onChange={(e) => setAnswer(p.key, e.target.value)}
                          className="min-h-16 resize-none rounded-xl text-[15px]"
                        />
                      )}
                      {p.attachmentRequired ? (
                        <div className="flex flex-col gap-1.5">
                          <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 self-start rounded-lg bg-field px-2.5 text-[13px] font-medium hover:bg-line-soft has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50">
                            <Paperclip className="size-3.5" aria-hidden="true" />
                            {offer.labels.attachFiles}
                            <input
                              type="file"
                              multiple
                              className="sr-only"
                              onChange={(e) => {
                                addFiles(p.key, e.target.files);
                                e.target.value = '';
                              }}
                            />
                          </label>
                          {files[p.key]?.list.length ? (
                            <ul className="flex flex-wrap gap-1.5">
                              {files[p.key]?.list.map((f, j) => (
                                <li key={`${f.name}-${j}`} className="inline-flex h-7 max-w-full items-center gap-1 rounded-full border border-line bg-white ps-2.5 pe-1 text-xs dark:bg-panel">
                                  <span className="min-w-0 truncate">{f.name}</span>
                                  <Button variant="ghost"
                                    type="button"
                                    aria-label={offer.labels.removeFile.replace('{name}', f.name)}
                                    title={offer.labels.removeFile.replace('{name}', f.name)}
                                    onClick={() => dropFile(p.key, j)}
                                    className="flex size-5 flex-none items-center justify-center rounded-full text-subtle hover:bg-surface focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                                  >
                                    <X className="size-3" aria-hidden="true" />
                                  </Button>
                                </li>
                              ))}
                            </ul>
                          ) : null}
                          {files[p.key]?.error ? (
                            <p role="alert" className="text-xs text-danger">
                              {files[p.key]?.error}
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" size="sm" disabled={offer.busy || fb === 'pending' || !answer.trim()} onClick={() => check(i, answer)} className="rounded-xl">
                          {fb === 'pending' ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Send className="rtl:-scale-x-100" aria-hidden="true" />}
                          {offer.labels.checkAnswer}
                        </Button>
                        <Button type="button" size="sm" variant="ghost" disabled={offer.busy || fb === 'pending'} onClick={() => check(i, null)} className="rounded-xl">
                          <SkipForward className="rtl:-scale-x-100" aria-hidden="true" />
                          {offer.labels.skipQuestion}
                        </Button>
                      </div>
                      {fb === 'error' ? (
                        <p role="alert" className="text-xs text-danger">
                          {offer.labels.tutorFailed}
                        </p>
                      ) : fb && fb !== 'pending' ? (
                        <div role="status" className="flex flex-col gap-1 rounded-xl bg-surface px-3 py-2 text-[15px]">
                          <p className={cn('text-[13px] font-semibold', tone.text)}>{offer.labels.verdict[fb.verdict]}</p>
                          <Markdown readingAt={playing?.key === `${p.key}#fb` ? readingOffset(playing.text, playing.chars, fb.text) : undefined}>{fb.text}</Markdown>
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </>
          )}
            </div>
          </li>
        );
      })}
      {offer.add ? (
        <li>
          <Button variant="ghost"
            type="button"
            disabled={offer.busy}
            onClick={() => void offer.add?.()}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-[18px] border-2 border-dashed border-line text-sm font-medium text-ink-muted hover:bg-surface focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
          >
            <Plus className="size-4" aria-hidden="true" />
            {offer.labels.addPart}
          </Button>
        </li>
      ) : null}
      </ol>
    </div>
  );
}

/** Part colours: questions saffron, multiple choice violet, teaching content the accent blue. */
const TONES = {
  question: { icon: CircleHelp, block: 'bg-amber-soft', pill: 'bg-amber', text: 'text-[#7A4E06]', correct: 'border-amber bg-amber-soft/60' },
  choice: { icon: ListChecks, block: 'bg-violet-soft', pill: 'bg-[#7C5CD6]', text: 'text-violet', correct: 'border-[#7C5CD6] bg-[#F7F4FD]' },
  content: { icon: BookOpen, block: 'bg-brand-soft', pill: 'bg-brand', text: 'text-brand-strong', correct: 'border-brand bg-brand-soft/60' },
} as const;

function SectionPickForm({
  offer,
  cancelLabel,
  onClose,
}: {
  offer: NonNullable<ReturnType<typeof useCourseSectionsOffer>>;
  cancelLabel: string;
  onClose: () => void;
}) {
  return (
    <div className="mb-4">
      <Assistant label={offer.pickLabel}>
        <ul className="flex flex-col gap-1.5">
          {offer.items.map((s) => (
            <li key={s.id}>
              <Button variant="ghost"
                type="button"
                onClick={() => {
                  onClose();
                  offer.open(s.id);
                }}
                className="h-auto w-full justify-start rounded-xl border border-line bg-panel px-3 py-2 text-start text-sm font-medium whitespace-normal break-words hover:bg-brand-soft focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                {s.title.trim() || offer.untitled}
              </Button>
            </li>
          ))}
        </ul>
        <Button type="button" size="sm" variant="ghost" onClick={onClose} className="mt-2 rounded-xl">
          {cancelLabel}
        </Button>
      </Assistant>
    </div>
  );
}

function SectionToolForm({
  offer,
  tool,
  saveLabel,
  cancelLabel,
  onClose,
}: {
  offer: NonNullable<ReturnType<typeof useSectionPartsOffer>>;
  tool: Exclude<SectionChatTool, 'pickSection' | null>;
  saveLabel: string;
  cancelLabel: string;
  onClose: () => void;
}) {
  const [settings, setSettings] = useState(offer.settings);
  const [instructions, setInstructions] = useState('');
  const saveSettings = async () => {
    try {
      await offer.saveSettings({
        title: settings.title.trim().slice(0, 200),
        audience: settings.audience.trim().slice(0, 500),
        description: settings.description.slice(0, 6000),
        override: settings.override,
        courseAudience: settings.courseAudience,
      });
      onClose();
    } catch {
      /* workspace shows the error */
    }
  };
  const generate = async (brief: string) => {
    const text = brief.trim().slice(0, 4000);
    if (!text) return;
    try {
      await offer.generateAssessment(text);
      setInstructions('');
      onClose();
    } catch {
      /* workspace shows the error */
    }
  };
  return (
    <div className="mb-4">
      {tool === 'settings' ? (
        <Assistant label={offer.labels.editSettings}>
          <form
            className="flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void saveSettings();
            }}
          >
            <div className="flex flex-col gap-1">
              <Label htmlFor="section-settings-title">{offer.labels.title}</Label>
              <Input id="section-settings-title" value={settings.title} maxLength={200} disabled={offer.busy} onChange={(e) => setSettings((s) => ({ ...s, title: e.target.value }))} className="rounded-xl" />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="section-settings-description">{offer.labels.description}</Label>
              <Textarea id="section-settings-description" rows={5} value={settings.description} maxLength={6000} disabled={offer.busy} onChange={(e) => setSettings((s) => ({ ...s, description: e.target.value }))} className="min-h-28 rounded-xl" />
            </div>
            <SectionAudienceFields
              t={offer.coursesT}
              course={settings.courseAudience}
              audience={settings.audience}
              override={settings.override}
              disabled={offer.busy}
              onChange={(audience, override) => setSettings((s) => ({ ...s, audience, override }))}
            />
            <div className="flex flex-wrap gap-2">
              {/* Empty audience inherits the course; otherwise it needs a real description. */}
              <Button type="submit" size="sm" disabled={offer.busy || !settings.title.trim() || [1, 2].includes(settings.audience.trim().length)} className="rounded-xl">
                <Check aria-hidden="true" />
                {saveLabel}
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={onClose} className="rounded-xl">
                <X aria-hidden="true" />
                {cancelLabel}
              </Button>
            </div>
          </form>
        </Assistant>
      ) : (
        <Assistant label={offer.labels.addAssessment}>
          <form
            className="flex flex-col gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void generate(instructions);
            }}
          >
            <div className="flex flex-col gap-1">
              <Label htmlFor="section-assess-instructions">{offer.labels.instructions}</Label>
              <Textarea id="section-assess-instructions" rows={4} value={instructions} maxLength={4000} disabled={offer.busy} onChange={(e) => setInstructions(e.target.value)} placeholder={offer.labels.instructionsPh} className="min-h-24 rounded-xl" />
            </div>
            {offer.suggestedAssessments.length ? (
              <div className="flex flex-col gap-1.5">
                <p className="text-sm font-medium">{offer.labels.suggestions}</p>
                <ul className="flex flex-wrap gap-2">
                  {offer.suggestedAssessments.map((s) => (
                    <li key={s}>
                      <Button variant="ghost"
                        type="button"
                        disabled={offer.busy}
                        onClick={() => void generate(s)}
                        className="h-auto max-w-full justify-start rounded-full border border-dashed border-violet/40 px-3 py-1.5 text-start text-sm font-normal whitespace-normal break-words hover:bg-violet-soft disabled:opacity-50"
                      >
                        {s}
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="sm" disabled={offer.busy || !instructions.trim()} className="rounded-xl">
                <Sparkles aria-hidden="true" />
                {offer.labels.generate}
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={onClose} className="rounded-xl">
                {cancelLabel}
              </Button>
            </div>
          </form>
        </Assistant>
      )}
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


function TeacherWelcome({ t, welcome, onPrompt }: { t: Dictionary['chat']; welcome: NonNullable<Parameters<typeof ChatPanel>[0]['welcome']>; onPrompt: (text: string) => void }) {
  const hour = useHour();
  const greet = hour === null ? t.welcome : (hour < 12 ? t.greetMorning : hour < 18 ? t.greetAfternoon : t.greetEvening).replace('{name}', welcome.name);
  const card = 'flex h-auto flex-col items-start justify-start gap-2.5 font-normal whitespace-normal rounded-[18px] border border-line bg-white p-4 dark:bg-panel text-start shadow-card transition-[box-shadow,translate] hover:shadow-lift focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none motion-safe:hover:-translate-y-0.5';
  return (
    <div className="flex min-h-0 flex-1 flex-col justify-center gap-5">
      <div className="flex flex-col gap-2">
        <p className="font-medium text-brand">{greet}</p>
        <h1 className="text-[28px] leading-tight font-semibold tracking-tight text-pretty">{t.welcomeAsk}</h1>
      </div>
      <ul className="grid grid-cols-2 gap-2.5">
        {welcome.suggestions.map((s) => {
          const body = (
            <>
              <span className={cn('flex size-[38px] items-center justify-center rounded-xl', s.tone)}>
                <s.icon className="size-5" />
              </span>
              <span className="flex flex-col gap-0.5">
                <strong className="text-[15px] font-semibold">{s.title}</strong>
                <span className="text-[13px] text-subtle">{s.sub}</span>
              </span>
            </>
          );
          return (
            <li key={s.title} className="flex">
              {s.href ? (
                <Link href={s.href} className={cn(card, 'flex-1')}>
                  {body}
                </Link>
              ) : (
                <Button variant="ghost" type="button" className={cn(card, 'flex-1')} onClick={() => onPrompt(s.prompt ?? s.title)}>
                  {body}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
