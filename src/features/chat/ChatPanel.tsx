'use client';

import { Bold, BookOpen, CalendarCheck, Check, ChevronDown, ChevronRight, CircleAlert, ClipboardCheck, CircleHelp, Eye, FileImage, GraduationCap, ImageOff, Italic, List, ListOrdered, ListChecks, Paperclip, Pencil, PenLine, Plus, Sparkles, TriangleAlert, Trash2, UserPlus, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { cn } from 'cn';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { z } from 'zod';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ChatMessage } from '@/components/chat-message';
import { NativeSwitch } from '@/components/native-switch';
import { Button } from '@/components/ui/button';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Logo } from '@/components/brand/Logo';
import type { Dictionary } from '@/i18n/get-dictionary';
import { Icon } from '@/features/shell/icons';
import { PreviewPills, LessonActionCard, type LessonActions } from '@/features/shell/PreviewPills';
import { useCourseLessonsOffer } from '@/features/shell/course-lessons-offer';
import { useLessonPartsOffer, type LessonExams } from '@/features/shell/lesson-parts-offer';
import { ImprovementPills, suggestionSchema, type Suggestion } from '@/features/chat/ImprovementPills';
import { ThinkingStatus } from '@/features/chat/ThinkingStatus';
import { chatsChanged, resetChat, useLive } from '@/features/chat/live-chat';
import { useStickChatToEnd } from '@/features/chat/stick-to-end';
import { submitOnEnter } from '@/features/chat/submit-on-enter';
import { splitProgress, type ProgressBlock } from '@/features/chat/progress-blocks';
import { Markdown } from '@/features/courses/Markdown';
import { MicButton } from '@/features/courses/Dictation';
import { AddToNotesButton } from '@/features/courses/LessonNotes';
import { clipLessonNote, partClip } from '@/features/courses/lesson-notes';
import { LessonAudienceFields } from '@/features/courses/AudienceFields';
import { VoiceSelect } from '@/features/courses/CourseForms';
import { isImageKind, type DiagramFocus } from '@/features/courses/types';

type Role = 'admin' | 'teacher' | 'student' | 'organization';
export type LessonChatTool = 'settings' | 'assessment' | 'pickLesson' | null;
interface Msg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  error?: string;
  /** Server-computed actions under a reply (improvement exercises for weak finished lessons). */
  suggestions?: Suggestion[];
  /** When it was sent (ms), for the time beside the name. */
  at?: number;
}

const messagesSchema = z.object({
  items: z.array(z.object({ id: z.string(), role: z.enum(['user', 'assistant']), content: z.string(), model: z.string().nullable(), createdAt: z.coerce.date().optional(), suggestions: z.array(suggestionSchema).catch([]).optional() })),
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

const GUEST_HISTORY = 11; // + the new message = the backend's max of 12

export function ChatPanel({
  t,
  role,
  guest,
  extraPills,
  actions,
  header,
  intro,
  welcome,
  lessonTool = null,
  onLessonTool,
}: {
  t: Dictionary['chat'];
  role: Role | 'guest';
  guest?: Guest;
  extraPills?: { label: string; onClick: () => void }[];
  /** Replaces the pills above the composer while editing a lesson: shown as /commands the composer can run. */
  actions?: LessonActions;
  /** Extra header content next to the logo (the lesson title and Save while editing a lesson). */
  header?: React.ReactNode;
  /** An assistant message shown first (e.g. the create-course form); hides the empty state. */
  intro?: React.ReactNode;
  /** Teacher empty state: greeting plus task cards. */
  welcome?: { name: string; suggestions: ChatSuggestion[] };
  lessonTool?: LessonChatTool;
  onLessonTool?: (tool: LessonChatTool) => void;
}) {
  const params = useSearchParams();
  const router = useRouter();
  // Kept outside the panel (live-chat), so changing the page never changes the conversation shown here.
  const [conversationId, setConversationId] = useLive<'conversationId'>('conversationId');
  const [messages, setMessages] = useLive<'messages', Msg[]>('messages');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useLive<'busy'>('busy');
  const [stream, setAbort] = useLive<'abort'>('abort');
  const composer = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [fileNote, setFileNote] = useState<string | null>(null);
  const [remaining, setRemaining] = useState(guest?.remaining ?? Infinity);
  const outOfQuestions = remaining <= 0;
  // Slash commands: "/" in an empty composer filters the lesson actions; Enter runs the first one that matches.
  const slash = actions && input.startsWith('/') ? input.slice(1).trim().toLocaleLowerCase() : null;
  const commands = actions && slash ? actions.actions.filter((a) => a.label.toLocaleLowerCase().includes(slash)) : actions?.actions;
  const runCommand = (run: () => void) => {
    if (slash !== null) setInput('');
    run();
  };
  const runFirstCommand = () => {
    const first = commands?.find((a) => !a.disabled);
    if (first) runCommand(first.onClick);
  };

  const errorText = (code: string) =>
    code === 'AI_NOT_CONFIGURED' ? t.notConfigured : code === 'AI_QUOTA_EXCEEDED' ? t.quota : code === 'GUEST_LIMIT_REACHED' ? t.guestLimit : t.error;

  // ?c=<id> opens a conversation, ?c=new starts fresh, ?q= prefills the composer.
  const c = params.get('c');
  const q = params.get('q');
  useEffect(() => {
    if (!c || c === conversationId) return; // our own ?c=<new id> must not abort the live stream
    if (c === 'new' || guest) {
      resetChat();
      // Drop ?c=new so a later remount doesn't start over again; other parameters stay.
      const rest = new URLSearchParams(params.toString());
      rest.delete('c');
      router.replace(`?${rest.toString()}`, { scroll: false });
      return;
    }
    resetChat();
    setConversationId(c);
    void fetch(`/api/v1/conversations/${encodeURIComponent(c)}/messages`)
      .then(async (r) => (r.ok ? messagesSchema.parse(await r.json()).items.map((m) => ({ ...m, at: m.createdAt?.getTime() })) : []))
      .then(setMessages, () => setMessages([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to URL changes
  }, [c]);
  useEffect(() => {
    if (q) setInput(q);
  }, [q]);
  const scroller = useStickChatToEnd(`${messages.at(-1)?.id ?? ''}|${messages.length}`);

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
      setAbort(ctrl);
      const userMsg: Msg = { id: crypto.randomUUID(), role: 'user', content, at: Date.now() };
      const replyId = crypto.randomUUID();
      setMessages((m) => [...m, userMsg, { id: replyId, role: 'assistant', content: '', at: Date.now() }]);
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
            chatsChanged();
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
          else if (event === 'title') chatsChanged();
          else if (event === 'suggestions') {
            const items = z.object({ items: z.array(suggestionSchema) }).safeParse(data);
            if (items.success) patch((m) => ({ ...m, suggestions: items.data.items }));
          }
        }
        if (!guest) router.refresh();
      } catch (e) {
        if (!ctrl.signal.aborted) patch((m) => ({ ...m, error: e instanceof Error ? e.message : 'UNKNOWN' }));
      } finally {
        setBusy(false);
      }
    },
    [busy, conversationId, router, guest, messages, outOfQuestions, files, t.attached, setBusy, setMessages, setConversationId, setAbort],
  );

  const placeholder = guest ? guest.t.placeholder : role === 'teacher' ? t.placeholderTeacher : role === 'student' ? t.placeholderStudent : t.placeholderAdmin;
  const empty = role === 'student' ? t.emptyStudent : t.emptyAdmin;
  const label = guest ? guest.t.guide : role === 'student' ? t.tutor : t.assistant;
  const lessonParts = useLessonPartsOffer();
  const courseLessons = useCourseLessonsOffer();
  const quiet = messages.length === 0 && !lessonParts?.parts.length && !lessonParts?.exams?.items.length && !lessonTool && !intro;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className={cn('flex flex-none items-center gap-2.5 px-4 pt-3 pb-1', header && 'pb-2')}>
        <Logo size="sm" iconOnly />
        {header}
      </header>
      <div ref={scroller} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-3" aria-live="polite">
        {/* The gap above the composer: padding on a non-shrinking inner box, so it always follows the last message. */}
        <div className="flex min-h-full flex-[1_0_auto] flex-col pb-6">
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
        {lessonParts?.parts.length ? <LessonPartMessages offer={lessonParts} cancelLabel={t.cancel} /> : null}
        {lessonParts?.exams?.items.length ? <LessonExamCards exams={lessonParts.exams} /> : null}
        {lessonTool === 'pickLesson' && courseLessons ? (
          <LessonPickForm offer={courseLessons} cancelLabel={t.cancel} onClose={() => onLessonTool?.(null)} />
        ) : null}
        {lessonParts && lessonTool && lessonTool !== 'pickLesson' ? (
          <LessonToolForm
            key={lessonTool}
            offer={lessonParts}
            tool={lessonTool}
            saveLabel={t.save}
            cancelLabel={t.cancel}
            onClose={() => onLessonTool?.(null)}
          />
        ) : null}
        <div className="flex flex-col gap-4">
          {messages.map((m) =>
            m.role === 'user' ? (
              <ChatMessage key={m.id} from="user" at={m.at} className="whitespace-pre-wrap">
                {m.content}
              </ChatMessage>
            ) : !m.content && !m.error ? (
              <ThinkingStatus key={m.id} label={t.thinking} />
            ) : (
              <Assistant key={m.id} label={label} at={m.at}>
                {/* Model output as sanitized Markdown: never raw HTML. */}
                {m.content ? <AssistantBody content={m.content} t={t} /> : null}
                {m.error ? (
                  <Alert className="border-amber/30 bg-amber-soft">
                    <AlertDescription className="text-alert">{errorText(m.error)}</AlertDescription>
                  </Alert>
                ) : null}
              </Assistant>
            ),
          )}
          {/* Next-step chips under the latest reply only, outside its bubble (e.g. "Assign Addition practice to Younus"). */}
          {role !== 'student' && !busy && messages.at(-1)?.suggestions?.length ? <ImprovementPills key={messages.at(-1)?.id} t={t} items={messages.at(-1)?.suggestions ?? []} /> : null}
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

      {actions && commands ? (
        <LessonActionCard actions={commands.map((a) => ({ ...a, onClick: () => runCommand(a.onClick) }))} empty={slash !== null && !commands.length ? t.noCommand : undefined} />
      ) : (
        <PreviewPills extras={extraPills ?? (role === 'student' && !guest ? [{ label: t.todayPill, icon: CalendarCheck, disabled: busy || outOfQuestions, onClick: () => void send(t.todayPill) }] : undefined)} />
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (slash !== null) runFirstCommand();
          else void send(input);
        }}
        // The whole box acts as the input: clicks on its padding focus the textarea; the pill carries the focus ring.
        onMouseDown={(e) => {
          if (e.target === e.currentTarget || (e.target as HTMLElement).dataset.composerPad !== undefined) {
            e.preventDefault();
            composer.current?.focus();
          }
        }}
        className="m-3 mt-1 flex cursor-text flex-col gap-2"
      >
        <Label className="font-normal leading-[inherit] text-[length:inherit] select-auto sr-only" htmlFor="m3-composer">
          {placeholder}
        </Label>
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
        {/* Slim pill design: + · text · mic inside one rounded line, a big send beside it. The text grows up to 400px. */}
        <div data-composer-pad className="flex items-end gap-2">
          <div data-composer-pad className="flex min-w-0 flex-1 items-end gap-1 rounded-[26px] border border-line-soft bg-panel py-[6px] ps-2 pe-1.5 shadow-[0_1px_2px_rgba(20,26,38,.06),0_10px_24px_-14px_rgba(20,26,38,.35)] transition-shadow focus-within:border-brand focus-within:ring-4 focus-within:ring-brand/12">
            {guest ? null : (
              <>
                <Input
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
                  className="flex size-[38px] flex-none items-center justify-center rounded-full bg-field text-ink-muted hover:bg-line-soft hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
                >
                  <Plus className="size-[18px]" aria-hidden="true" />
                </Button>
              </>
            )}
            <Textarea
              id="m3-composer"
              ref={composer}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (slash !== null) {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    setInput('');
                    return;
                  }
                  const first = commands?.find((a) => !a.disabled);
                  return submitOnEnter(e, () => first && runCommand(first.onClick));
                }
                submitOnEnter(e, () => void send(input));
              }}
              enterKeyHint="send"
              rows={1}
              maxLength={guest ? 2000 : 8000}
              disabled={outOfQuestions}
              placeholder={actions ? t.placeholderSlash : placeholder}
              className="max-h-[400px] min-h-[38px] min-w-0 flex-1 resize-none overflow-y-auto rounded-none border-0 bg-transparent px-1.5 py-2 text-[15px] leading-[22px] shadow-none outline-none placeholder:text-subtle focus-visible:border-0 focus-visible:ring-0 focus-visible:outline-none disabled:bg-transparent disabled:opacity-100 dark:bg-transparent dark:disabled:bg-transparent"
            />
            <MicButton
              labels={{ dictate: t.dictate, stop: t.stopDictation, denied: t.micDenied, error: t.micError }}
              disabled={outOfQuestions || busy}
              onText={(said) => setInput((v) => (v.trim() ? `${v.trimEnd()} ${said}` : said))}
              className="flex size-[38px] flex-none items-center justify-center rounded-full text-ink-muted hover:bg-line-soft hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-50"
            />
          </div>
          {busy ? (
            <Button type="button" variant="secondary" onClick={() => stream?.abort()} aria-label={t.stop} title={t.stop} className="size-[52px] flex-none rounded-full bg-amber-soft text-alert hover:bg-amber-soft/80">
              <Icon name="stop" size={16} />
            </Button>
          ) : (
            <Button type="submit" size="icon" disabled={(!input.trim() && !files.length) || outOfQuestions} aria-label={t.send} title={t.send} className="size-[52px] flex-none rounded-full shadow-[0_8px_16px_-8px_rgba(36,86,214,.8)] disabled:opacity-40 disabled:shadow-none">
              <Icon name="send" size={18} />
            </Button>
          )}
        </div>
        <span data-composer-pad className="truncate text-center text-xs text-subtle">
          {t.enterHint}
        </span>
      </form>
    </div>
  );
}

const FORMATS = [
  { key: 'bold', icon: Bold, wrap: '**' },
  { key: 'italic', icon: Italic, wrap: '_' },
  { key: 'bullets', icon: List, wrap: '- ' },
  { key: 'numbered', icon: ListOrdered, wrap: '1. ' },
] as const;

/** A date as the value of a datetime-local input, in the browser's time zone. */
const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

/** The lesson's exams after its parts: each opens in the exam builder. */
function LessonExamCards({ exams }: { exams: LessonExams }) {
  return (
    <section className="mb-4 flex flex-col gap-2" aria-label={exams.heading}>
      <h2 className="px-1 text-xs font-semibold tracking-wide text-subtle uppercase">{exams.heading}</h2>
      {exams.items.map((e) => (
        <Link key={e.id} href={e.href} className="flex items-center gap-3 rounded-2xl border border-line bg-white px-3.5 py-3 hover:bg-field focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none dark:bg-panel">
          <span className={cn('flex size-9 flex-none items-center justify-center rounded-xl', e.published ? 'bg-success-soft text-success' : 'bg-amber-soft text-[#7A4E06] dark:text-amber')}>
            <ClipboardCheck className="size-4.5" aria-hidden="true" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-[14px] font-semibold" dir="auto">
              {e.title}
            </span>
            <span className="truncate text-xs text-ink-muted">{e.meta}</span>
          </span>
          <ChevronRight className="size-4 flex-none text-subtle rtl:-scale-x-100" aria-hidden="true" />
        </Link>
      ))}
    </section>
  );
}

function LessonPartMessages({ offer, cancelLabel }: { offer: NonNullable<ReturnType<typeof useLessonPartsOffer>>; cancelLabel: string }) {
  const [editing, setEditing] = useState<number | null>(null);
  // Parts start collapsed; this holds the ones the teacher opened.
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (key: string) =>
    setExpanded((cur) => {
      const next = new Set(cur);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const [draft, setDraft] = useState({ title: '', content: '', question: '', attachmentRequired: false, diagramId: '', nodes: [] as string[] });
  // Parts ticked for bulk delete, by key; keys of removed parts simply stop matching.
  const [picked, setPicked] = useState<readonly string[]>([]);
  const chosen = offer.parts.flatMap((p, i) => (picked.includes(p.key) ? [i] : []));
  const allPicked = offer.parts.length > 0 && chosen.length === offer.parts.length;
  const removeParts = async (indexes: number[]) => {
    await offer.remove(indexes);
    setPicked([]);
  };
  const pe = offer.coursesT.partEdit;
  const [contentMode, setContentMode] = useState<'write' | 'preview'>('write');
  const contentRef = useRef<HTMLTextAreaElement>(null);
  /** Wraps the selection in Markdown, or prefixes its lines for lists. */
  const format = (wrap: string) => {
    const el = contentRef.current;
    if (!el) return;
    const { selectionStart: from, selectionEnd: to, value } = el;
    const picked = value.slice(from, to);
    const next = wrap.endsWith(' ') ? picked.split('\n').map((l, n) => (wrap === '1. ' ? `${n + 1}. ` : wrap) + l).join('\n') : `${wrap}${picked}${wrap}`;
    setDraft((d) => ({ ...d, content: (value.slice(0, from) + next + value.slice(to)).slice(0, 6000) }));
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(from, from + next.length);
    });
  };
  const startEdit = (i: number) => {
    const p = offer.parts[i];
    if (!p) return;
    setContentMode('write');
    setDraft({
      title: p.title,
      content: p.content,
      question: p.question ?? '',
      attachmentRequired: p.attachmentRequired,
      diagramId: p.diagramFocus?.diagramId ?? '',
      nodes: p.diagramFocus?.nodes ?? [],
    });
    setEditing(i);
    offer.showPart?.(i);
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
      // Parts with both a chart and an image show both (chart first); there is no pick any more.
      material: null,
    });
    setEditing(null);
  };
  const field = 'min-h-11 rounded-xl border-[1.5px] border-[#D6DCE6] dark:border-line';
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
      {offer.parts.length && editing == null ? (
        <div className="flex flex-wrap items-center gap-3 px-1">
          <Label className="leading-[inherit] select-auto inline-flex items-center gap-2 text-[13px] font-medium text-ink-muted">
            <input type="checkbox" className="size-4 accent-brand" checked={allPicked} ref={(el) => { if (el) el.indeterminate = chosen.length > 0 && !allPicked; }} onChange={(e) => setPicked(e.target.checked ? offer.parts.map((p) => p.key) : [])} disabled={offer.busy} />
            {offer.labels.selectAll}
          </Label>
          {chosen.length ? (
            <Button type="button" variant="ghost" size="sm" disabled={offer.busy} onClick={() => void removeParts(chosen)} className="text-danger hover:bg-danger/10">
              <Trash2 aria-hidden="true" />
              {offer.labels.deleteSelected.replace('{n}', String(chosen.length))}
            </Button>
          ) : null}
        </div>
      ) : null}
      {/* Tinted blocks: the whole part sits on its type colour; the content is on a white inner card. */}
      <ol className="flex flex-col gap-3.5">
      {offer.parts.map((p, i) => {
        // Editing keeps a part open.
        const open = expanded.has(p.key) || editing === i;
        const tone = TONES[p.tone];
        const ToneIcon = tone.icon;
        return (
          <li
            key={p.key}
            // Selecting a part (a click on the card itself, not on its controls) shows it in the material panel.
            onClick={(e) => {
              if (!(e.target as HTMLElement).closest('button, a, input, textarea, select, label, form')) offer.showPart?.(i);
            }}
            className={cn('flex flex-col gap-2.5 rounded-[18px] p-3', editing === i ? 'bg-[#FCF1DE] ring-2 ring-[#E9A23B] dark:bg-amber/10' : tone.block)}>
            <div className="flex items-center gap-2 px-1">
              {editing == null ? (
                <input type="checkbox" className="size-4 flex-none accent-brand" checked={picked.includes(p.key)} onChange={(e) => setPicked((cur) => (e.target.checked ? [...cur, p.key] : cur.filter((k) => k !== p.key)))} disabled={offer.busy} aria-label={offer.labels.selectPart.replace('{n}', String(i + 1))} />
              ) : null}
              <span className={cn('inline-flex h-6 flex-none items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-white', tone.pill)}>
                <ToneIcon className="size-3.5" aria-hidden="true" />
                {p.typeLabel}
              </span>
              <span className={cn('min-w-0 truncate text-[13px] font-semibold', tone.text)}>
                {offer.labels.partOf.replace('{n}', String(i + 1)).replace('{total}', String(offer.parts.length))}
              </span>
              <span className="flex-1" />
              {editing === i ? (
                <span className="inline-flex flex-none items-center gap-1 text-[13px] font-semibold text-brand">
                  <Pencil className="size-3.5" aria-hidden="true" />
                  {pe.editing}
                </span>
              ) : (
                <span className="flex flex-none gap-0.5">
                  <Button variant="ghost"
                    type="button"
                    disabled={offer.busy || !offer.previewPart}
                    aria-label={offer.labels.preview}
                    title={offer.labels.preview}
                    onClick={() => offer.previewPart?.(i)}
                    className={cn(iconBtn, 'text-ink-muted hover:bg-white/70')}
                  >
                    <GraduationCap aria-hidden="true" />
                  </Button>
                  <Button variant="ghost" type="button" disabled={offer.busy} aria-label={offer.labels.edit} title={offer.labels.edit} onClick={() => startEdit(i)} className={cn(iconBtn, 'text-ink-muted hover:bg-white/70')}>
                    <Pencil aria-hidden="true" />
                  </Button>
                  <Button variant="ghost"
                    type="button"
                    disabled={offer.busy}
                    aria-label={offer.labels.delete}
                    title={offer.labels.delete}
                    onClick={() => void removeParts([i])}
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
              className="flex flex-col gap-3.5"
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
            >
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`part-${p.key}-title`} className="text-[13px] font-semibold">
                  {offer.labels.title}
                </Label>
                <Input id={`part-${p.key}-title`} dir="auto" value={draft.title} maxLength={200} onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))} className={field} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`part-${p.key}-content`} className="text-[13px] font-semibold">
                  {pe.contentLabel}
                </Label>
                <div className="overflow-hidden rounded-xl border-[1.5px] border-[#D6DCE6] focus-within:border-brand dark:border-line">
                  <div className="flex items-center gap-0.5 border-b border-[#F0F2F6] px-1.5 py-1 dark:border-line">
                    {FORMATS.map(({ key, icon: FIcon, wrap }) => (
                      <Button key={key} variant="ghost" type="button" size="icon-sm" disabled={contentMode === 'preview'} aria-label={pe[key]} title={pe[key]} onClick={() => format(wrap)} className="size-7 rounded-lg text-ink-muted">
                        <FIcon aria-hidden="true" />
                      </Button>
                    ))}
                    <span className="flex-1" />
                    <span role="group" className="flex rounded-lg bg-[#F3F5F9] p-0.5 dark:bg-surface">
                      {(['write', 'preview'] as const).map((m) => (
                        <Button
                          key={m}
                          variant="ghost"
                          type="button"
                          aria-pressed={contentMode === m}
                          onClick={() => setContentMode(m)}
                          className={cn('h-6 gap-1 rounded-md px-2 text-xs font-medium text-ink-muted [&_svg]:size-3.5', contentMode === m && 'bg-white text-ink shadow-xs dark:bg-panel')}
                        >
                          {m === 'write' ? <PenLine aria-hidden="true" /> : <Eye aria-hidden="true" />}
                          {pe[m]}
                        </Button>
                      ))}
                    </span>
                  </div>
                  {contentMode === 'write' ? (
                    <Textarea
                      ref={contentRef}
                      id={`part-${p.key}-content`}
                      dir="auto"
                      rows={6}
                      value={draft.content}
                      maxLength={6000}
                      onChange={(e) => setDraft((d) => ({ ...d, content: e.target.value }))}
                      className="min-h-32 rounded-none border-0 shadow-none focus-visible:ring-0"
                    />
                  ) : (
                    <div id={`part-${p.key}-content`} className="min-h-32 px-3 py-2">
                      {draft.content.trim() ? <Markdown>{draft.content}</Markdown> : <p className="text-sm text-subtle">{pe.emptyPreview}</p>}
                    </div>
                  )}
                </div>
              </div>
              {p.question !== null ? (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`part-${p.key}-question`} className="text-[13px] font-semibold">
                    {offer.labels.question}
                    <span className="font-normal text-subtle">· {pe.questionHint}</span>
                  </Label>
                  <Textarea id={`part-${p.key}-question`} dir="auto" rows={2} value={draft.question} maxLength={2000} onChange={(e) => setDraft((d) => ({ ...d, question: e.target.value }))} className={cn(field, 'min-h-[60px]')} />
                </div>
              ) : null}
              {offer.diagrams.length ? (
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-1.5 text-[13px] font-semibold">{pe.highlight}</legend>
                  {offer.diagrams.length > 1 || !draft.diagramId ? (
                    <NativeSelect
                      aria-label={offer.coursesT.material.focus}
                      value={draft.diagramId}
                      onChange={(e) => setDraft((d) => ({ ...d, diagramId: e.target.value, nodes: [] }))}
                      className="w-full [&_select]:h-9 [&_select]:rounded-xl [&_select]:border-[1.5px] [&_select]:border-[#D6DCE6] [&_select]:bg-white dark:[&_select]:border-line dark:[&_select]:bg-field"
                    >
                      <NativeSelectOption value="">{offer.coursesT.material.none}</NativeSelectOption>
                      {offer.diagrams.map((d) => (
                        <NativeSelectOption key={d.id} value={d.id}>
                          {d.title}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  ) : null}
                  {draft.diagramId ? (
                    <div className="flex flex-wrap gap-1.5">
                      {offer.diagrams
                        .find((d) => d.id === draft.diagramId)
                        ?.nodes.map((n, ni) => {
                          const on = draft.nodes.includes(n.id);
                          return (
                            <Button
                              key={n.id}
                              variant="ghost"
                              type="button"
                              aria-pressed={on}
                              onClick={() => setDraft((d) => ({ ...d, nodes: on ? d.nodes.filter((id) => id !== n.id) : [...d.nodes, n.id] }))}
                              className={cn(
                                'h-8 max-w-full gap-1.5 rounded-full border-[1.5px] px-2.5 ps-1 text-[13px] font-medium',
                                on ? 'border-brand bg-[#E7EEFC] text-brand-strong hover:bg-[#E7EEFC]' : 'border-[#E2E6EC] bg-white text-ink-muted dark:border-line dark:bg-panel',
                              )}
                            >
                              <span className={cn('flex size-5 flex-none items-center justify-center rounded-full text-[11px] font-semibold tabular-nums', on ? 'bg-brand text-white' : 'bg-[#F3F5F9] dark:bg-surface')}>{ni + 1}</span>
                              <span className="truncate" dir="auto">
                                {n.label}
                              </span>
                            </Button>
                          );
                        })}
                      <Button
                        variant="ghost"
                        type="button"
                        aria-pressed={!draft.nodes.length}
                        onClick={() => setDraft((d) => ({ ...d, nodes: [] }))}
                        className="h-8 gap-1 rounded-full border-[1.5px] border-dashed border-[#D6DCE6] px-2.5 text-[13px] text-subtle dark:border-line"
                      >
                        <X aria-hidden="true" />
                        {pe.none}
                      </Button>
                    </div>
                  ) : null}
                </fieldset>
              ) : null}
              {p.tone !== 'content' ? (
                <Label className="font-normal leading-[inherit] select-auto flex cursor-pointer items-center gap-2.5 text-sm">
                  <NativeSwitch checked={draft.attachmentRequired} onChange={(e) => setDraft((d) => ({ ...d, attachmentRequired: e.target.checked }))} />
                  {pe.attachment}
                </Label>
              ) : null}
              <div className="-mx-4 -mb-3.5 flex items-center gap-2 border-t border-[#F0F2F6] px-4 py-3 dark:border-line">
                <span className="flex-1" />
                <Button type="button" variant="outline" onClick={() => setEditing(null)} className="h-[38px] rounded-[11px]">
                  <X aria-hidden="true" />
                  {cancelLabel}
                </Button>
                <Button type="submit" disabled={offer.busy || !draft.title.trim() || !draft.content.trim()} className="h-[38px] rounded-[11px]">
                  <Check aria-hidden="true" />
                  {pe.savePart}
                </Button>
              </div>
            </form>
          ) : (
            <>
              {/* The title toggles the part's body. */}
              <div className="flex items-start gap-0.5">
                <Button variant="ghost"
                  type="button"
                  aria-expanded={open}
                  aria-controls={`part-${p.key}-body`}
                  onClick={() => {
                    if (!open) offer.showPart?.(i);
                    toggle(p.key);
                  }}
                  className="-m-1 flex h-auto min-w-0 flex-1 items-start justify-start gap-2 rounded-lg p-1 text-start whitespace-normal hover:bg-surface focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  <span className="min-w-0 flex-1 text-[17px] font-semibold break-words">{p.title}</span>
                  <ChevronDown className={cn('mt-1 size-4 flex-none text-subtle transition-transform', open && 'rotate-180')} aria-hidden="true" />
                </Button>
                <AddToNotesButton
                  t={offer.coursesT.notes}
                  onClick={() =>
                    clipLessonNote(
                      partClip({ title: p.title, content: p.content, question: p.question, options: p.options }),
                      offer.coursesT.notes.added,
                    )
                  }
                  className="mt-0.5 rounded-lg text-ink-muted"
                />
              </div>
              {open ? (
                <div id={`part-${p.key}-body`} className="flex flex-col gap-2.5">
                  {p.content ? <Markdown>{p.content}</Markdown> : null}
                  {p.question ? <p className="font-medium break-words">{p.question}</p> : null}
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
                            <div className={row}>{text}</div>
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </div>
              ) : null}
              {offer.renderVideo?.(i)}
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

function LessonPickForm({
  offer,
  cancelLabel,
  onClose,
}: {
  offer: NonNullable<ReturnType<typeof useCourseLessonsOffer>>;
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

function LessonToolForm({
  offer,
  tool,
  saveLabel,
  cancelLabel,
  onClose,
}: {
  offer: NonNullable<ReturnType<typeof useLessonPartsOffer>>;
  tool: Exclude<LessonChatTool, 'pickLesson' | null>;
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
        askLimit: settings.askLimit,
        narrationVoice: settings.narrationVoice,
        dueAt: settings.dueAt,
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
              <Label htmlFor="lesson-settings-title">{offer.labels.title}</Label>
              <Input id="lesson-settings-title" value={settings.title} maxLength={200} disabled={offer.busy} onChange={(e) => setSettings((s) => ({ ...s, title: e.target.value }))} className="rounded-xl" />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="lesson-settings-description">{offer.labels.description}</Label>
              <Textarea id="lesson-settings-description" rows={5} value={settings.description} maxLength={6000} disabled={offer.busy} onChange={(e) => setSettings((s) => ({ ...s, description: e.target.value }))} className="min-h-28 rounded-xl" />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="lesson-settings-ask-limit">{offer.labels.askLimit}</Label>
              <Input
                id="lesson-settings-ask-limit"
                type="number"
                min={0}
                max={100}
                value={settings.askLimit}
                disabled={offer.busy}
                onChange={(e) => {
                  const n = Number.parseInt(e.target.value, 10);
                  setSettings((s) => ({ ...s, askLimit: e.target.value === '' || !Number.isInteger(n) ? 20 : Math.min(100, Math.max(0, n)) }));
                }}
                className="rounded-xl"
              />
              <p className="text-xs text-subtle">{offer.labels.askLimitHint}</p>
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="lesson-settings-due">{offer.labels.dueAt}</Label>
              <Input
                id="lesson-settings-due"
                type="datetime-local"
                value={settings.dueAt ? localInput(new Date(settings.dueAt)) : ''}
                min={localInput(new Date())}
                disabled={offer.busy}
                onChange={(e) => setSettings((s) => ({ ...s, dueAt: e.target.value ? new Date(e.target.value).toISOString() : null }))}
                className="rounded-xl"
              />
              <p className="text-xs text-subtle">{offer.labels.dueAtHint}</p>
            </div>
            <VoiceSelect
              t={offer.coursesT}
              id="lesson-settings-voice"
              inherit
              value={settings.narrationVoice}
              hasVoice={offer.hasVoice}
              hint={offer.coursesT.voice.lessonVoiceHint}
              onChange={(narrationVoice) => setSettings((s) => ({ ...s, narrationVoice }))}
            />
            <LessonAudienceFields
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
              <Label htmlFor="lesson-assess-instructions">{offer.labels.instructions}</Label>
              <Textarea id="lesson-assess-instructions" rows={4} value={instructions} maxLength={4000} disabled={offer.busy} onChange={(e) => setInstructions(e.target.value)} placeholder={offer.labels.instructionsPh} className="min-h-24 rounded-xl" />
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

/** An assistant message in the "Names + times" style: spark avatar, name, time, white bubble. */
function Assistant({ label, at, children }: { label: string; at?: number; children: React.ReactNode }) {
  return (
    <ChatMessage from="assistant" name={label} at={at} className="flex flex-col gap-2">
      {children}
    </ChatMessage>
  );
}


/** The reply text, with any validated ```progress blocks drawn as donut charts beside it. */
function AssistantBody({ content, t }: { content: string; t: Dictionary['chat'] }) {
  const { text, charts } = splitProgress(content);
  return (
    <div className="flex flex-wrap items-start gap-3">
      {text ? (
        <div className="m3-prose min-w-0 flex-[1_1_16rem]" dir="auto">
          <Markdown>{text}</Markdown>
        </div>
      ) : null}
      {charts.length ? (
        <ul className="flex flex-none flex-wrap gap-2">
          {charts.map((c, i) => (
            <ProgressDonut key={i} c={c} t={t} />
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function ProgressDonut({ c, t }: { c: ProgressBlock; t: Dictionary['chat'] }) {
  const pct = Math.round(c.percent);
  return (
    <li className="flex w-36 flex-col items-center gap-1 rounded-2xl border border-line bg-white p-3 text-center shadow-card dark:bg-panel">
      <span className="relative flex size-20 items-center justify-center">
        <svg viewBox="0 0 36 36" className="absolute inset-0 size-full -rotate-90" role="img" aria-label={`${c.learner ? `${c.learner}: ` : ''}${t.progressLabel.replace('{course}', c.course).replace('{p}', String(pct))}`}>
          <circle cx="18" cy="18" r="15.9" fill="none" strokeWidth="3.5" className="stroke-line-soft" />
          {pct > 0 ? <circle cx="18" cy="18" r="15.9" fill="none" strokeWidth="3.5" strokeLinecap="round" pathLength={100} strokeDasharray={`${pct} 100`} className={pct >= 100 ? 'stroke-success' : 'stroke-brand'} /> : null}
        </svg>
        <span className="text-base font-semibold tabular-nums" aria-hidden="true">
          {pct}%
        </span>
      </span>
      {c.learner ? (
        <span className="line-clamp-1 text-sm font-semibold" dir="auto">
          {c.learner}
        </span>
      ) : null}
      <span className="text-[11px] tracking-wide text-subtle uppercase">{t.progressCourse}</span>
      <span className="line-clamp-2 text-xs font-medium" dir="auto">
        {c.course}
      </span>
      {c.total ? <span className="text-[11px] text-subtle tabular-nums">{t.progressParts.replace('{done}', String(c.done)).replace('{total}', String(c.total))}</span> : null}
    </li>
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
