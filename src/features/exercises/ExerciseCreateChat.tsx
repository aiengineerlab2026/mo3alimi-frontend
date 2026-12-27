'use client';

import { BookOpen, Check, ExternalLink, RefreshCw, Send, SkipForward, Users } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Logo } from '@/components/brand/Logo';
import { ChatMessage } from '@/components/chat-message';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ThinkingStatus } from '@/features/chat/ThinkingStatus';
import { useStickChatToEnd } from '@/features/chat/stick-to-end';
import { submitOnEnter } from '@/features/chat/submit-on-enter';
import { bff, ClientApiError } from '@/features/courses/client-api';
import { Icon } from '@/features/shell/icons';
import type { Dictionary } from '@/i18n/get-dictionary';
import { exerciseSchema, recipientsSchema, type Exercise, type Recipients } from './schemas';
import { Label } from '@/components/ui/label';

type T = Dictionary['exercises'];
type Step = 'description' | 'focus' | 'course' | 'learners' | 'working' | 'draft' | 'failed' | 'assigned';
interface Line {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  at: number;
  draft?: Exercise;
}
const errText = (t: T, e: unknown) => (e instanceof ClientApiError ? (t.errors as Record<string, string>)[e.code] : undefined) ?? t.failed;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A draft's questions as the teacher reviews them, with the keys. */
export function QuestionList({ t, questions }: { t: T; questions: Exercise['questions'] }) {
  return (
    <ol className="flex flex-col gap-2.5">
      {questions.map((q) => (
        <li key={q.position} className="flex flex-col gap-1 rounded-xl border border-line bg-panel px-3 py-2 text-[14px]">
          <span className="text-xs text-subtle">
            {q.position + 1}. {t.types[q.type]}
          </span>
          <p className="m3-prose whitespace-pre-wrap" dir="auto">
            {q.prompt}
          </p>
          {q.objective ? (
            <span className="text-xs text-violet" dir="auto">
              {t.objective}: {q.objective}
            </span>
          ) : null}
          {q.pairs ? (
            <ul className="flex flex-col gap-0.5 ps-3 text-ink-muted">
              {q.pairs.map((p, i) => (
                <li key={i} dir="auto">
                  {p.left} ↔ {p.right}
                </li>
              ))}
            </ul>
          ) : null}
          {q.options ? (
            <ul className="flex flex-col gap-0.5 ps-3">
              {q.options.map((o) => (
                <li key={o.id} className={o.id === q.correctOptionId ? 'font-medium text-success' : 'text-ink-muted'} dir="auto">
                  {o.id === q.correctOptionId ? <Check className="me-1 inline size-3.5" aria-label={t.correct} /> : null}
                  {o.text}
                </li>
              ))}
            </ul>
          ) : q.expectedAnswer ? (
            <p className="text-xs text-ink-muted" dir="auto">
              {t.expected}: {q.expectedAnswer}
            </p>
          ) : null}
          {q.hint ? (
            <p className="text-xs text-ink-muted" dir="auto">
              {t.hint}: {q.hint}
            </p>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

/** Exercise creation as a conversation: description, focus, course, learners; then an AI draft to revise and send. */
export function ExerciseCreateChat({ t, chat, lang }: { t: T; chat: Dictionary['chat']; lang: 'ar' | 'en' }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>('description');
  const [lines, setLines] = useState<Line[]>(() => [{ id: 1, role: 'assistant', text: t.askDescription, at: Date.now() }]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState<string | null>(null);
  const [recipients, setRecipients] = useState<Recipients | null>(null);
  const [form, setForm] = useState({ description: '', focus: '', courseId: '' });
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [exercise, setExercise] = useState<Exercise | null>(null);
  const nextId = useRef(2);
  const composer = useRef<HTMLTextAreaElement>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    bff('/exercises/recipients', recipientsSchema).then(setRecipients, () => setRecipients({ courses: [] }));
    return () => {
      alive.current = false;
    };
  }, []);
  const push = (role: Line['role'], text: string, draft?: Exercise) => setLines((m) => [...m, { id: nextId.current++, role, text, draft, at: Date.now() }]);
  const scroller = useStickChatToEnd(`${lines.length}|${waiting ? 1 : 0}`);
  useEffect(() => {
    if (!busy) composer.current?.focus();
  }, [busy, step]);
  const courses = recipients?.courses.filter((c) => c.learners.length) ?? [];
  const course = courses.find((c) => c.courseId === form.courseId);

  /** Waits for the background job to finish the draft, then shows it. */
  async function follow(started: Exercise) {
    let e = started;
    while (e.status === 'generating' && alive.current) {
      await sleep(2000);
      e = await bff(`/exercises/${e.id}`, exerciseSchema);
    }
    if (!alive.current) return;
    setExercise(e);
    if (e.status === 'draft') {
      setStep('draft');
      push('assistant', t.ready.replace('{n}', String(e.questions.length)), e);
    } else {
      setStep('failed');
      push('assistant', t.genFailed);
    }
  }

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(true);
    setWaiting(label);
    try {
      await fn();
    } catch (e) {
      push('assistant', errText(t, e));
    } finally {
      setWaiting(null);
      setBusy(false);
    }
  }

  const askCourse = () => {
    setStep('course');
    push('assistant', courses.length ? t.askCourse : t.noCourses);
  };

  function answer(raw: string) {
    if (busy) return;
    const text = raw.trim();
    setInput('');
    if (step === 'description') {
      if (text) push('user', text);
      if (text.length < 10) return push('assistant', t.needDescription);
      setForm((f) => ({ ...f, description: text }));
      setStep('focus');
      return push('assistant', t.askFocus);
    }
    if (step === 'focus') {
      push('user', text || t.skip);
      setForm((f) => ({ ...f, focus: text }));
      return askCourse();
    }
    if ((step === 'draft' || step === 'failed') && exercise && text) {
      push('user', text);
      void run(t.revising, async () => {
        const e = await bff(`/exercises/${exercise.id}/revise`, exerciseSchema, { method: 'POST', body: { instruction: text } });
        setStep('working');
        await follow(e);
      });
    }
  }

  function chooseCourse(id: string, title: string) {
    push('user', title);
    setForm((f) => ({ ...f, courseId: id }));
    const c = courses.find((x) => x.courseId === id);
    setPicked(new Set(c?.learners.map((l) => l.id)));
    setStep('learners');
    push('assistant', t.askLearners);
  }

  function create() {
    if (!picked.size) return push('assistant', t.pickOne);
    push('user', course?.learners.filter((l) => picked.has(l.id)).map((l) => l.displayName).join('، ') ?? '');
    void run(t.generating, async () => {
      const e = await bff('/exercises', exerciseSchema, { method: 'POST', body: { courseId: form.courseId, description: form.description, focus: form.focus, studentIds: [...picked] } });
      setStep('working');
      await follow(e);
    });
  }

  function assign() {
    if (!exercise) return;
    void run(t.assign, async () => {
      const e = await bff(`/exercises/${exercise.id}/assign`, exerciseSchema, { method: 'POST' });
      setExercise(e);
      setStep('assigned');
      push('assistant', t.assigned.replace('{n}', String(e.assignments.length)));
      router.refresh();
    });
  }

  const lastId = lines.at(-1)?.id;
  const typing = step === 'description' || step === 'focus' || step === 'draft' || step === 'failed';
  const placeholder = step === 'description' ? t.descriptionPh : step === 'focus' ? t.focusPh : t.revisePh;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-none items-center px-4 pt-3 pb-1">
        <Logo size="sm" iconOnly />
      </header>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-8" aria-live="polite">
        <div className="flex flex-col gap-4">
          {lines.map((m) =>
            m.role === 'user' ? (
              <ChatMessage key={m.id} from="user" at={m.at} className="whitespace-pre-wrap">
                <span dir="auto">{m.text}</span>
              </ChatMessage>
            ) : (
              <ChatMessage key={m.id} from="assistant" name={chat.assistant} at={m.at} bubble={false}>
                <div className="flex min-w-0 flex-col gap-2">
                  <p className="m3-prose w-full rounded-2xl rounded-se-sm border border-line bg-white px-3.5 py-2.5 text-[14px] leading-relaxed whitespace-pre-wrap dark:bg-panel">{m.text}</p>
                  {m.draft ? <QuestionList t={t} questions={m.draft.questions} /> : null}
                  {m.id === lastId && step === 'course' ? (
                    <div className="flex flex-wrap gap-2">
                      {courses.map((c) => (
                        <Button key={c.courseId} type="button" variant="outline" size="sm" className="rounded-full" onClick={() => chooseCourse(c.courseId, c.title)}>
                          <BookOpen aria-hidden="true" />
                          <span dir="auto">{c.title}</span>
                        </Button>
                      ))}
                    </div>
                  ) : null}
                  {m.id === lastId && step === 'learners' && course ? (
                    <fieldset className="flex flex-col gap-1.5 rounded-xl border border-line bg-panel p-3">
                      <legend className="sr-only">{t.askLearners}</legend>
                      <Label className="leading-[inherit] select-auto flex items-center gap-2 text-sm font-medium">
                        <input type="checkbox" className="size-4 accent-brand" checked={picked.size === course.learners.length} onChange={(e) => setPicked(new Set(e.target.checked ? course.learners.map((l) => l.id) : []))} />
                        {t.everyone}
                      </Label>
                      <div className="flex max-h-48 flex-col gap-1 overflow-y-auto ps-6">
                        {course.learners.map((l) => (
                          <Label key={l.id} className="font-normal leading-[inherit] select-auto flex items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              className="size-4 accent-brand"
                              checked={picked.has(l.id)}
                              onChange={(e) =>
                                setPicked((s) => {
                                  const n = new Set(s);
                                  if (e.target.checked) n.add(l.id);
                                  else n.delete(l.id);
                                  return n;
                                })
                              }
                            />
                            <span dir="auto">{l.displayName}</span>
                          </Label>
                        ))}
                      </div>
                      <Button type="button" size="sm" disabled={busy || !picked.size} onClick={create} className="mt-1 self-start rounded-full">
                        <Users aria-hidden="true" />
                        {t.continue}
                      </Button>
                    </fieldset>
                  ) : null}
                  {m.id === lastId && step === 'draft' && exercise ? (
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" size="sm" disabled={busy} onClick={assign} className="rounded-full">
                        <Send className="rtl:-scale-x-100" aria-hidden="true" />
                        {t.assign}
                      </Button>
                    </div>
                  ) : null}
                  {m.id === lastId && step === 'failed' && exercise ? (
                    <Button type="button" size="sm" variant="outline" disabled={busy} className="self-start rounded-full" onClick={() => answer(t.retry)}>
                      <RefreshCw aria-hidden="true" />
                      {t.retry}
                    </Button>
                  ) : null}
                  {m.id === lastId && step === 'assigned' && exercise ? (
                    <Button type="button" size="sm" className="self-start rounded-full" onClick={() => router.push(`/${lang}/teacher/exercises/${exercise.id}`)}>
                      <ExternalLink className="rtl:-scale-x-100" aria-hidden="true" />
                      {t.openPage}
                    </Button>
                  ) : null}
                </div>
              </ChatMessage>
            ),
          )}
          {waiting ? <ThinkingStatus label={waiting} /> : null}
        </div>
      </div>
      {step === 'focus' ? (
        <div className="flex px-4">
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => answer('')} className="rounded-full">
            <SkipForward className="rtl:-scale-x-100" aria-hidden="true" />
            {t.skip}
          </Button>
        </div>
      ) : null}
      {typing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            answer(input);
          }}
          className="m-3 mt-1 cursor-text rounded-[18px] border-[1.5px] border-input bg-panel p-2 shadow-brand transition-shadow focus-within:border-brand focus-within:ring-3 focus-within:ring-ring/30"
        >
          <Label className="font-normal leading-[inherit] text-[length:inherit] select-auto sr-only" htmlFor="m3-exercise-composer">
            {placeholder}
          </Label>
          <Textarea
            id="m3-exercise-composer"
            ref={composer}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => submitOnEnter(e, () => answer(input))}
            enterKeyHint="send"
            rows={2}
            maxLength={step === 'description' ? 4000 : 2000}
            disabled={busy}
            placeholder={placeholder}
            className="max-h-[300px] min-h-0 resize-none overflow-y-auto border-0 bg-transparent px-2 py-1 text-[15px] shadow-none outline-none placeholder:text-subtle focus-visible:border-0 focus-visible:ring-0 focus-visible:outline-none disabled:bg-transparent disabled:opacity-100 dark:bg-transparent dark:disabled:bg-transparent"
          />
          <div className="flex items-center justify-end">
            <Button type="submit" size="icon-lg" disabled={busy || (step !== 'focus' && !input.trim())} aria-label={chat.send} className="rounded-full disabled:opacity-40">
              <Icon name="send" size={18} />
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
