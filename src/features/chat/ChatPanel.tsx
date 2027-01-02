'use client';

import { CalendarCheck, Check, CircleAlert, ExternalLink, History, MessageSquarePlus, Plus, Sparkles, TriangleAlert, UserPlus, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { cn } from 'cn';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { z } from 'zod';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ChatMessage } from '@/components/chat-message';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { GrowingBook, Logo } from '@/components/brand/Logo';
import type { Dictionary } from '@/i18n/get-dictionary';
import { Icon } from '@/features/shell/icons';
import { PreviewPills, LessonActionCard, type LessonActions } from '@/features/shell/PreviewPills';
import { useLessonPartsOffer} from '@/features/shell/lesson-parts-offer';
import { ImprovementPills, suggestionSchema, type Suggestion } from '@/features/chat/ImprovementPills';
import { ThinkingStatus } from '@/features/chat/ThinkingStatus';
import { useChatTitle } from '@/features/chat/ChatHistory';
import { chatsChanged, resetChat, useLive } from '@/features/chat/live-chat';
import { useStickChatToEnd } from '@/features/chat/stick-to-end';
import { submitOnEnter } from '@/features/chat/submit-on-enter';
import { COMPOSER_MIC, COMPOSER_PILL, COMPOSER_PLUS, COMPOSER_SEND, COMPOSER_TEXT } from '@/features/chat/composer-pill';
import { splitProgress, type ProgressBlock } from '@/features/chat/progress-blocks';
import { socketReply } from '@/features/chat/chat-socket';
import { Markdown } from '@/features/courses/Markdown';
import { MicButton } from '@/features/courses/Dictation';
import { bff, bffUploadProgress } from '@/features/courses/client-api';
import { documentListSchema, documentSchema, isImageKind, jobSchema, lessonSchema, type CourseDocument } from '@/features/courses/types';
import { AttachmentRows, type Attachment } from '@/features/chat/AttachmentRows';
import { AddPartTool } from '@/features/chat/AddPartTool';
import { LessonAudienceFields } from '@/features/courses/AudienceFields';
import { VoiceSelect } from '@/features/courses/CourseForms';

type Role = 'admin' | 'teacher' | 'student' | 'organization';
export type LessonChatTool = 'settings' | 'assessment' | 'part' | null;
interface Msg {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  error?: string;
  /** Server-computed actions under a reply (improvement exercises for weak finished lessons). */
  suggestions?: Suggestion[];
  /** A course or lesson the chat's tools created (server ids), opened by a button under the reply. */
  created?: Created | null;
  /** When it was sent (ms), for the time beside the name. */
  at?: number;
}

const createdItemSchema = z.object({ kind: z.enum(['course', 'lesson']), courseId: z.uuid(), lessonId: z.uuid().nullable(), title: z.string(), files: z.enum(['reference', 'slides', 'both']).nullable().catch(null).default(null) });
type Created = z.infer<typeof createdItemSchema>;
const messagesSchema = z.object({
  items: z.array(z.object({ id: z.string(), role: z.enum(['user', 'assistant']), content: z.string(), model: z.string().nullable(), createdAt: z.coerce.date().optional(), suggestions: z.array(suggestionSchema).catch([]).optional(), created: createdItemSchema.nullable().catch(null).optional() })),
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

const noop = () => () => {};
/** Local hour on the client; null on the server so the greeting never mismatches during hydration. */
const useHour = () => useSyncExternalStore(noop, () => new Date().getHours(), () => null);

/**
 * Files sent with a message that made a course or lesson: each is uploaded to that course's documents and read by
 * the server, then (for a lesson) linked as its references or slides before its content is written. The backend
 * checks type, size and ownership again on every call.
 */
async function uploadAttachments(made: Created, files: File[], update: (i: number, a: Partial<Attachment>) => void, units: Record<string, string>) {
  const docs: CourseDocument[] = [];
  for (const [i, file] of files.entries()) {
    try {
      update(i, { state: 'uploading', share: 0 });
      let doc = await bffUploadProgress(`/courses/${made.courseId}/documents`, documentSchema, file, (share) => update(i, { share }));
      update(i, { state: 'reading' });
      for (let n = 0; n < 60 && doc.status === 'processing'; n++) {
        await new Promise((r) => setTimeout(r, 1000));
        doc = (await bff(`/courses/${made.courseId}/documents`, documentListSchema)).items.find((d) => d.id === doc.id) ?? doc;
      }
      if (doc.status !== 'ready') throw new Error(doc.errorCode ?? 'UNREADABLE_FILE');
      docs.push(doc);
      update(i, { state: 'ready', units: `${doc.unitCount} ${units[doc.kind] ?? ''}`.trim() });
    } catch {
      update(i, { state: 'failed' });
    }
  }
  if (made.kind !== 'lesson' || !made.lessonId) return;
  // Shown during the lesson (the AI matches a page or slide to each part): every file for "slides"; for "both" the
  // PowerPoints and images (else the first file), the rest only feed the AI.
  const showAll = made.files === 'slides';
  const anySlides = docs.some((d) => d.kind === 'pptx' || isImageKind(d.kind));
  const references = docs.map((d, i) => ({ documentId: d.id, fromUnit: 1, toUnit: Math.max(1, d.unitCount), showDuringExplanation: made.files !== 'reference' && (showAll || (anySlides ? d.kind === 'pptx' || isImageKind(d.kind) : i === 0)) }));
  if (references.length) await bff(`/lessons/${made.lessonId}/references`, lessonSchema, { method: 'PUT', body: { references } });
  await bff(`/lessons/${made.lessonId}/generate`, jobSchema, { method: 'POST', headers: { 'idempotency-key': `gen-${made.lessonId}` } });
}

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
  welcome?: { name: string };
  lessonTool?: LessonChatTool;
  onLessonTool?: (tool: LessonChatTool) => void;
}) {
  const params = useSearchParams();
  const router = useRouter();
  // Kept outside the panel (live-chat), so changing the page never changes the conversation shown here.
  const [conversationId, setConversationId] = useLive<'conversationId'>('conversationId');
  const chatTitle = useChatTitle(guest ? null : conversationId);
  const [messages, setMessages] = useLive<'messages', Msg[]>('messages');
  const [input, setInput] = useState('');
  const [busy, setBusy] = useLive<'busy'>('busy');
  const [stream, setAbort] = useLive<'abort'>('abort');
  const composer = useRef<HTMLTextAreaElement>(null);
  const pathLang = usePathname().split('/')[1] === 'ar' ? 'ar' : 'en';
  const fileRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  // Files of the last message, kept until the chat creates the course or lesson they belong to.
  const held = useRef<File[]>([]);
  const [uploads, setUploads] = useState<Attachment[]>([]);
  const attaching = uploads.some((u) => u.state === 'uploading' || u.state === 'reading');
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
    code === 'AI_NOT_CONFIGURED' ? t.notConfigured : code === 'AI_MISSING_CREDENTIALS' ? t.missingCredentials : code === 'AI_MISSING_MODEL_ID' ? t.missingModelId : code === 'AI_QUOTA_EXCEEDED' ? t.quota : code === 'GUEST_LIMIT_REACHED' ? t.guestLimit : t.error;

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

  const lessonParts = useLessonPartsOffer();
  const send = useCallback(
    async (text: string) => {
      const names = files.map((f) => f.name.replace(/[{}\n]/g, '')).filter(Boolean);
      if (files.length) held.current = files;
      const content = [text.trim(), names.length ? `${t.attached}: ${names.join(', ')}` : ''].filter(Boolean).join('\n');
      if (!content || busy || outOfQuestions || attaching) return;
      setBusy(true);
      setUploads([]);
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
        // On a lesson page the lesson assistant goes first: it acts on requests and answers about the course.
        if (lessonParts?.assist && !guest && !names.length) {
          const history = [...messages.filter((m) => m.content && !m.error).slice(-10).map(({ role, content }) => ({ role, content })), { role: 'user' as const, content }];
          if (await lessonParts.assist(history, (text) => patch((m) => ({ ...m, content: text })))) return;
        }
        let events: AsyncIterable<{ event: string; data: unknown }>;
        if (guest) {
          // Guest chat lives only in this tab: the history is sent along and never stored by the server.
          const history = messages.filter((m) => m.content && !m.error).slice(-GUEST_HISTORY).map(({ role, content }) => ({ role, content }));
          const res = await fetch('/api/v1/guest/chat', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ messages: [...history, { role: 'user', content }] }),
            signal: ctrl.signal,
          });
          if (!res.ok || !res.body) {
            const body = errorSchema.safeParse(await res.json().catch(() => null));
            const code = body.success ? body.data.error.code : res.status === 429 ? 'AI_QUOTA_EXCEEDED' : 'UNKNOWN';
            if (code === 'GUEST_LIMIT_REACHED') setRemaining(0);
            throw new Error(code);
          }
          events = sse(res.body);
        } else {
          let id = conversationId;
          if (!id) {
            const r = await fetch('/api/v1/conversations', { method: 'POST', signal: ctrl.signal });
            if (!r.ok) throw new Error('UNKNOWN');
            id = createdSchema.parse(await r.json()).id;
            setConversationId(id);
            chatsChanged();
          }
          // Signed-in chat streams over socket.io, straight from the backend (see chat-socket.ts).
          events = socketReply(id, content, held.current.length, ctrl.signal);
        }
        for await (const { event, data } of events) {
          const d = data as { text?: string; code?: string; remaining?: number };
          if (typeof d.remaining === 'number') setRemaining(d.remaining);
          if (event === 'delta' && d.text) patch((m) => ({ ...m, content: m.content + d.text }));
          else if (event === 'error') patch((m) => ({ ...m, error: d.code ?? 'UNKNOWN' }));
          else if (event === 'title') chatsChanged();
          else if (event === 'suggestions') {
            const items = z.object({ items: z.array(suggestionSchema) }).safeParse(data);
            if (items.success) patch((m) => ({ ...m, suggestions: items.data.items }));
          } else if (event === 'created') {
            const made = createdItemSchema.safeParse(data);
            if (made.success) patch((m) => ({ ...m, created: made.data }));
            const sent = held.current;
            if (made.success && made.data.files && sent.length) {
              held.current = [];
              setUploads(sent.map((f, i) => ({ key: `${i}-${f.name}`, file: f, state: 'uploading', share: 0 })));
              const update = (i: number, a: Partial<Attachment>) => setUploads((all) => all.map((u, j) => (j === i ? { ...u, ...a } : u)));
              void uploadAttachments(made.data, sent, update, t.fileUnits)
                .catch(() => setFileNote(t.fileGenerateFailed))
                .finally(() => router.refresh());
            }
          }
        }
        if (!guest) router.refresh();
      } catch (e) {
        if (!ctrl.signal.aborted) patch((m) => ({ ...m, error: e instanceof Error ? e.message : 'UNKNOWN' }));
      } finally {
        setBusy(false);
      }
    },
    [busy, conversationId, router, guest, messages, outOfQuestions, attaching, files, lessonParts, t.attached, t.fileUnits, t.fileGenerateFailed, setBusy, setMessages, setConversationId, setAbort],
  );

  const placeholder = guest ? guest.t.placeholder : role === 'teacher' ? t.placeholderTeacher : role === 'student' ? t.placeholderStudent : t.placeholderAdmin;
  const empty = role === 'student' ? t.emptyStudent : t.emptyAdmin;
  const label = guest ? guest.t.guide : role === 'student' ? t.tutor : t.assistant;
  const quiet = messages.length === 0 && !lessonTool && !intro;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className={cn('flex flex-none items-center gap-2.5 px-4 pt-3 pb-1', (header || (messages.length && !guest)) && 'pb-2')}>
        {!header && messages.length && !guest ? (
          <ChatHeader t={t} title={chatTitle} messages={messages} />
        ) : (
          <>
            <Logo size="sm" iconOnly />
            {header}
          </>
        )}
      </header>
      <div ref={scroller} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-3" aria-live="polite">
        {/* The gap above the composer: padding on a non-shrinking inner box, so it always follows the last message. */}
        <div className="flex min-h-full flex-[1_0_auto] flex-col pb-6">
          {quiet && !guest && role !== 'guest' ? (
            welcome ? (
              <TeacherWelcome t={t} welcome={welcome} />
            ) : role === 'teacher' ? (
              <WelcomeCard title={t.welcome} />
            ) : (
              <WelcomeCard kicker={t.welcome} title={empty} small />
            )
          ) : null}
          {quiet && guest ? (
            <div className="flex flex-col gap-3 pt-6">
              <div className="flex flex-col items-center gap-2.5 pt-3 pb-2 text-center">
                <span className="flex size-16 items-center justify-center rounded-[20px] bg-brand-soft text-brand shadow-card ring-1 ring-brand-line/40">
                  <Icon name="compass" size={28} />
                </span>
                <h1 className="text-[30px] font-semibold tracking-tight">{guest.t.askTitle}</h1>
                <p className="text-[15px] text-subtle">{guest.t.askSub}</p>
              </div>
            </div>
          ) : null}
        {intro ? (
          <div className="mb-4">
            <Assistant label={label}>{intro}</Assistant>
          </div>
        ) : null}
        {lessonParts && lessonTool ? (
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
                {m.created ? (
                  <Link
                    href={`/${pathLang}/teacher/courses/${m.created.courseId}${m.created.lessonId ? `/lessons/${m.created.lessonId}` : ''}`}
                    className={cn(buttonVariants({ size: 'sm' }), 'self-start rounded-full')}
                  >
                    <ExternalLink className="rtl:-scale-x-100" aria-hidden="true" />
                    <span dir="auto">{(m.created.kind === 'course' ? t.openCourse : t.openLesson).replace('{title}', m.created.title)}</span>
                  </Link>
                ) : null}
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
        {/* Upload progress design: picked files show their size; after a create, each uploads, is read, then shows its pages. */}
        {files.length || uploads.length ? (
          <AttachmentRows
            items={files.length ? files.map((f, i) => ({ key: `${i}-${f.name}`, file: f, state: 'picked', share: 0 })) : uploads}
            labels={{ remove: t.removeFile, reading: t.fileReading, read: t.fileRead, failed: t.fileFailed }}
            onRemove={(key) => {
              if (files.length) setFiles((all) => all.filter((f, i) => `${i}-${f.name}` !== key));
              else setUploads((all) => all.filter((u) => u.key !== key));
              setFileNote(null);
            }}
          />
        ) : null}
        {attaching ? <p className="ps-1 text-[11.5px] text-ink-muted">{t.fileWait}</p> : null}
        {fileNote ? (
          <p role="status" className="text-xs text-alert">
            {fileNote}
          </p>
        ) : null}
        {/* One-line pill design: + · text · mic · send all inside one rounded line; the placeholder is cut with … and typed text grows the pill. */}
        <div data-composer-pad className={COMPOSER_PILL}>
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
                  className={COMPOSER_PLUS}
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
              className={COMPOSER_TEXT}
            />
            <MicButton
              labels={{ dictate: t.dictate, stop: t.stopDictation, denied: t.micDenied, error: t.micError }}
              disabled={outOfQuestions || busy}
              onText={(said) => setInput((v) => (v.trim() ? `${v.trimEnd()} ${said}` : said))}
              className={COMPOSER_MIC}
            />
          {busy ? (
            <Button type="button" variant="secondary" onClick={() => stream?.abort()} aria-label={t.stop} title={t.stop} className="size-10 flex-none rounded-full bg-amber-soft text-alert hover:bg-amber-soft/80">
              <Icon name="stop" size={16} />
            </Button>
          ) : (
            <Button type="submit" size="icon" disabled={(!input.trim() && !files.length) || outOfQuestions || attaching} aria-label={t.send} title={t.send} className={COMPOSER_SEND}>
              <Icon name="send" size={18} />
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}


/** A date as the value of a datetime-local input, in the browser's time zone. */
const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

function LessonToolForm({
  offer,
  tool,
  saveLabel,
  cancelLabel,
  onClose,
}: {
  offer: NonNullable<ReturnType<typeof useLessonPartsOffer>>;
  tool: Exclude<LessonChatTool, null>;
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
  if (tool === 'part') {
    return (
      <div className="mb-4">
        <AddPartTool offer={offer} cancelLabel={cancelLabel} onClose={onClose} />
      </div>
    );
  }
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


/** The reply text, with any validated ```progress blocks drawn as pie charts beside it. */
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
            <ProgressPie key={i} c={c} t={t} />
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function ProgressPie({ c, t }: { c: ProgressBlock; t: Dictionary['chat'] }) {
  const pct = Math.round(c.percent);
  const done = pct >= 100 ? 'fill-success' : 'fill-brand';
  return (
    <li className="flex w-36 flex-col items-center gap-1 rounded-2xl border border-line bg-white p-3 text-center shadow-card dark:bg-panel">
      {/* A pie: the done share as a wedge from 12 o'clock (a circle stroked as wide as its diameter), the rest behind it. */}
      <svg viewBox="0 0 32 32" className="size-20 -rotate-90" role="img" aria-label={`${c.learner ? `${c.learner}: ` : ''}${t.progressLabel.replace('{course}', c.course).replace('{p}', String(pct))}`}>
        <circle cx="16" cy="16" r="16" className="fill-line-soft" />
        {pct >= 100 ? <circle cx="16" cy="16" r="16" className={done} /> : pct > 0 ? <circle cx="16" cy="16" r="8" fill="none" strokeWidth="16" pathLength={100} strokeDasharray={`${pct} 100`} className="stroke-brand" /> : null}
      </svg>
      <span className="text-base font-semibold tabular-nums">{pct}%</span>
      <span className="flex items-center gap-2 text-[11px] text-subtle" aria-hidden="true">
        <span className="flex items-center gap-1">
          <span className={cn('size-2 rounded-full', pct >= 100 ? 'bg-success' : 'bg-brand')} />
          {t.progressDone}
        </span>
        <span className="flex items-center gap-1">
          <span className="size-2 rounded-full bg-line-soft" />
          {t.progressLeft}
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

/** Header once the chat has messages: when it started and how long it is above its AI title, then History and New. */
function ChatHeader({ t, title, messages }: { t: Dictionary['chat']; title: string; messages: Msg[] }) {
  const path = usePathname();
  const lang = path.split('/')[1] ?? 'en';
  const first = messages.find((m) => m.at)?.at;
  const day = !first || new Date(first).toDateString() === new Date().toDateString() ? t.today : new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(first);
  const count = t.messageCount.replace('{n}', new Intl.NumberFormat(lang).format(messages.filter((m) => m.content).length));
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5 border-b border-[#E1E6EE] pb-2.5 dark:border-line">
      <span className="flex size-[38px] flex-none items-center justify-center rounded-xl bg-white dark:bg-panel" aria-hidden="true">
        <GrowingBook size={22} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[11.5px] text-subtle">
          {day} · {count}
        </span>
        <h2 className="truncate text-[15px] font-semibold" dir="auto" title={title || t.newChat}>
          {title || t.newChat}
        </h2>
      </span>
      <Link href={`/${lang}/chats`} aria-label={t.history} title={t.history} className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'size-[34px] rounded-[10px]')}>
        <History aria-hidden="true" />
      </Link>
      {/* Same as the sidebar's New chat: the page stays, only the chat panel starts over. */}
      <Link href={`${path}?c=new`} scroll={false} className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'h-[34px] rounded-[10px] border-[#DFE4EC] bg-white px-3 dark:bg-panel')}>
        <MessageSquarePlus aria-hidden="true" />
        {t.newShort}
      </Link>
    </div>
  );
}

function TeacherWelcome({ t, welcome }: { t: Dictionary['chat']; welcome: NonNullable<Parameters<typeof ChatPanel>[0]['welcome']> }) {
  const hour = useHour();
  const greet = hour === null ? t.welcome : (hour < 12 ? t.greetMorning : hour < 18 ? t.greetAfternoon : t.greetEvening).replace('{name}', welcome.name);
  return <WelcomeCard kicker={greet} title={t.welcomeAsk} />;
}

/** Empty-chat placeholder (design "Welcome card"): logo and greeting on a soft card, a large faded logo in the corner. */
export function WelcomeCard({ kicker, title, small }: { kicker?: string; title: string; small?: boolean }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col justify-center">
      <div className="relative flex flex-col gap-3.5 overflow-hidden rounded-[26px] bg-[linear-gradient(160deg,#FFFFFF,#F4F7FE)] px-6 py-7 shadow-[0_1px_2px_rgb(20_26_38/.04),0_20px_40px_-28px_rgb(36_86_214/.45)] dark:bg-none dark:bg-panel">
        <span className="pointer-events-none absolute -end-10 -bottom-12 opacity-[.08]" aria-hidden="true">
          <GrowingBook size={220} />
        </span>
        <span className="flex size-14 flex-none items-center justify-center rounded-2xl bg-white shadow-[0_10px_24px_-12px_rgb(36_86_214/.5)] dark:bg-surface" aria-hidden="true">
          <GrowingBook size={44} />
        </span>
        <div className="relative flex flex-col gap-1">
          {kicker ? <p className="font-medium text-brand">{kicker}</p> : null}
          <h1 className={cn('leading-[1.2] font-bold tracking-[-0.02em] text-pretty', small ? 'text-xl' : 'text-[28px]')}>{title}</h1>
        </div>
      </div>
    </div>
  );
}
