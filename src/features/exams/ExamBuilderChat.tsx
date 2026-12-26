'use client';

import { ArrowLeftRight, BarChart3, BookOpen, Check, Eye, ListChecks, PenLine, Send, Settings2, SkipForward, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Logo } from '@/components/brand/Logo';
import { ChatMessage } from '@/components/chat-message';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { ThinkingStatus } from '@/features/chat/ThinkingStatus';
import { useStickChatToEnd } from '@/features/chat/stick-to-end';
import { submitOnEnter } from '@/features/chat/submit-on-enter';
import { bff, ClientApiError } from '@/features/courses/client-api';
import { Icon } from '@/features/shell/icons';
import type { Dictionary } from '@/i18n/get-dictionary';
import { QuestionForm, type QuestionBody } from './QuestionForm';
import { examOptionsSchema, examSchema, QUESTION_TYPES, type Exam, type ExamOptions, type QuestionType } from './schemas';

type T = Dictionary['exams'];
type Step = 'loading' | 'title' | 'marks' | 'course' | 'lesson' | 'menu' | 'question' | 'generate' | 'settings';
interface Line {
  id: number;
  role: 'user' | 'assistant';
  text: string;
  at: number;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const errText = (t: T, e: unknown) => (e instanceof ClientApiError ? (t.errors as Record<string, string>)[e.code] : undefined) ?? t.failed;
const TYPE_ICON = { multiple_choice: ListChecks, free_text: PenLine, matching: ArrowLeftRight } as const;
/** datetime-local wants local wall time without a zone. */
const toLocal = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

/**
 * The exam builder as a conversation in the assistant panel: name and total marks first, then an optional course
 * and lesson; afterwards pills add questions (by hand or by AI), change settings, preview and publish.
 * The exam page beside it shows the questions to edit, reorder and delete. The backend validates every step.
 */
export function ExamBuilderChat({ t, chat, lang, examId }: { t: T; chat: Dictionary['chat']; lang: 'ar' | 'en'; examId: string | null }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>(examId ? 'loading' : 'title');
  const [lines, setLines] = useState<Line[]>(() => (examId ? [] : [{ id: 1, role: 'assistant', text: t.askTitle, at: Date.now() }]));
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState<string | null>(null);
  const [options, setOptions] = useState<ExamOptions | null>(null);
  const [form, setForm] = useState({ title: '', totalMarks: 0, courseId: '' });
  const [exam, setExam] = useState<Exam | null>(null);
  const [qType, setQType] = useState<QuestionType>('multiple_choice');
  const [gen, setGen] = useState<{ types: QuestionType[]; count: number }>({ types: ['multiple_choice', 'free_text'], count: 5 });
  const nextId = useRef(2);
  const composer = useRef<HTMLTextAreaElement>(null);
  const alive = useRef(true);
  const base = `/${lang}/teacher/exams/exam`;

  const push = (role: Line['role'], text: string) => setLines((m) => [...m, { id: nextId.current++, role, text, at: Date.now() }]);
  const status = (e: Exam) => t.marksStatus.replace('{used}', String(e.marksUsed)).replace('{total}', String(e.totalMarks)).replace('{n}', String(e.questions.length));
  const scroller = useStickChatToEnd(`${lines.length}|${waiting ? 1 : 0}|${step}`);

  useEffect(() => {
    alive.current = true;
    bff('/exams/options', examOptionsSchema).then(setOptions, () => setOptions({ courses: [] }));
    return () => {
      alive.current = false;
    };
  }, []);

  // Opening an exam (directly, or another one while this chat stays mounted) loads it and shows the actions.
  useEffect(() => {
    if (!examId || exam?.id === examId) return;
    let off = false;
    bff(`/exams/${examId}`, examSchema).then(
      (e) => {
        if (off) return;
        setExam(e);
        setStep('menu');
        push('assistant', `${(e.status === 'published' ? t.openedPublished : t.opened).replace('{title}', e.title)}\n${status(e)}`);
      },
      () => !off && (setStep('menu'), push('assistant', t.failed)),
    );
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when the opened exam changes
  }, [examId]);

  useEffect(() => {
    if (!busy) composer.current?.focus();
  }, [busy, step]);

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(true);
    setWaiting(label);
    try {
      await fn();
    } catch (e) {
      push('assistant', errText(t, e));
      if (exam) setStep('menu');
    } finally {
      setWaiting(null);
      setBusy(false);
    }
  }

  const course = options?.courses.find((c) => c.id === (exam?.course?.id ?? form.courseId));

  function create(courseId: string, lessonId: string | null, f = form) {
    void run(t.creating, async () => {
      const e = await bff('/exams', examSchema, { method: 'POST', body: { title: f.title, totalMarks: f.totalMarks, courseId: courseId || null, lessonId } });
      setExam(e);
      setStep('menu');
      push('assistant', `${t.created.replace('{title}', e.title)}\n${status(e)}`);
      router.push(`${base}/${e.id}`);
    });
  }

  function chooseCourse(id: string, title: string) {
    push('user', title || t.noCourse);
    setForm((f) => ({ ...f, courseId: id }));
    const c = options?.courses.find((x) => x.id === id);
    if (c?.lessons.length) {
      setStep('lesson');
      return push('assistant', t.askLesson);
    }
    create(id, null);
  }

  function answer(raw: string) {
    if (busy) return;
    const text = raw.trim();
    setInput('');
    if (step === 'title') {
      if (text) push('user', text);
      if (text.length < 2) return push('assistant', t.needTitle);
      setForm((f) => ({ ...f, title: text.slice(0, 160) }));
      setStep('marks');
      return push('assistant', t.askMarks);
    }
    if (step === 'marks') {
      if (text) push('user', text);
      const n = Number(text.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))));
      if (!Number.isInteger(n) || n < 1 || n > 1000) return push('assistant', t.needMarks);
      setForm((f) => ({ ...f, totalMarks: n }));
      if (!options?.courses.length) return create('', null, { ...form, totalMarks: n });
      setStep('course');
      return push('assistant', t.askCourse);
    }
    if ((step === 'menu' || step === 'generate') && exam && text) {
      push('user', text);
      generate(text);
    }
  }

  function generate(instruction: string) {
    if (!exam) return;
    const before = exam.questions.length;
    void run(t.generating, async () => {
      let e = await bff(`/exams/${exam.id}/generate`, examSchema, { method: 'POST', body: { instruction, count: gen.count, types: gen.types } });
      while (e.generating && alive.current) {
        await sleep(2000);
        e = await bff(`/exams/${exam.id}`, examSchema);
      }
      if (!alive.current) return;
      setExam(e);
      setStep('menu');
      const added = e.questions.length - before;
      push('assistant', added > 0 ? `${t.generated.replace('{n}', String(added))}\n${status(e)}` : t.genFailed);
      router.refresh();
    });
  }

  function addQuestion(body: QuestionBody) {
    if (!exam) return;
    push('user', `${t.types[body.type]}: ${body.prompt}`);
    void run(t.saving, async () => {
      const e = await bff(`/exams/${exam.id}/questions`, examSchema, { method: 'POST', body });
      setExam(e);
      setStep('menu');
      push('assistant', `${t.added}\n${status(e)}`);
      router.refresh();
    });
  }

  function saveSettings(body: Record<string, unknown>) {
    if (!exam) return;
    void run(t.saving, async () => {
      const e = await bff(`/exams/${exam.id}`, examSchema, { method: 'PATCH', body });
      setExam(e);
      setStep('menu');
      push('assistant', t.settingsSaved);
      router.refresh();
    });
  }

  function publish() {
    if (!exam) return;
    push('user', t.publish);
    void run(t.publishing, async () => {
      // Fresh marks first: the exam page may have changed questions since.
      const now = await bff(`/exams/${exam.id}`, examSchema);
      if (now.marksUsed !== now.totalMarks) {
        setExam(now);
        return push('assistant', t.marksOff.replace('{used}', String(now.marksUsed)).replace('{total}', String(now.totalMarks)));
      }
      const e = await bff(`/exams/${exam.id}/publish`, examSchema, { method: 'POST' });
      setExam(e);
      push('assistant', e.template ? t.publishedLibrary : e.recipients.length ? t.publishedTo.replace('{n}', String(e.recipients.length)) : t.publishedCourse);
      router.refresh();
    });
  }

  const lastId = lines.at(-1)?.id;
  const published = exam?.status === 'published';
  const typing = step === 'title' || step === 'marks' || ((step === 'menu' || step === 'generate') && Boolean(exam) && !published);
  const placeholder = step === 'title' ? t.titlePh : step === 'marks' ? t.marksPh : t.genPh;
  const pill = 'rounded-full';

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
                  <p className="m3-prose w-full rounded-2xl rounded-se-sm border border-line bg-white px-3.5 py-2.5 text-[14px] leading-relaxed whitespace-pre-wrap dark:bg-panel" dir="auto">
                    {m.text}
                  </p>
                  {m.id === lastId && step === 'course' ? (
                    <div className="flex flex-wrap gap-2">
                      {options?.courses.map((c) => (
                        <Button key={c.id} type="button" variant="outline" size="sm" className={pill} disabled={busy} onClick={() => chooseCourse(c.id, c.title)}>
                          <BookOpen aria-hidden="true" />
                          <span dir="auto">{c.title}</span>
                        </Button>
                      ))}
                      <Button type="button" variant="ghost" size="sm" className={pill} disabled={busy} onClick={() => chooseCourse('', '')}>
                        <SkipForward className="rtl:-scale-x-100" aria-hidden="true" />
                        {t.noCourse}
                      </Button>
                    </div>
                  ) : null}
                  {m.id === lastId && step === 'lesson' && course ? (
                    <div className="flex flex-wrap gap-2">
                      {course.lessons.map((l) => (
                        <Button key={l.id} type="button" variant="outline" size="sm" className={pill} disabled={busy} onClick={() => (push('user', l.title), create(course.id, l.id))}>
                          <BookOpen aria-hidden="true" />
                          <span dir="auto">{l.title}</span>
                        </Button>
                      ))}
                      <Button type="button" variant="ghost" size="sm" className={pill} disabled={busy} onClick={() => (push('user', t.wholeCourse), create(course.id, null))}>
                        <SkipForward className="rtl:-scale-x-100" aria-hidden="true" />
                        {t.wholeCourse}
                      </Button>
                    </div>
                  ) : null}
                  {m.id === lastId && step === 'question' && exam ? (
                    <QuestionForm key={`${qType}-${m.id}`} t={t} type={qType} lessons={course?.lessons ?? []} suggestedMarks={exam.totalMarks - exam.marksUsed} busy={busy} onSubmit={addQuestion} onCancel={() => setStep('menu')} />
                  ) : null}
                  {m.id === lastId && step === 'generate' ? (
                    <fieldset className="flex flex-col gap-2 rounded-xl border border-line bg-panel p-3 text-sm">
                      <legend className="sr-only">{t.generate}</legend>
                      <div className="flex flex-wrap gap-3">
                        {QUESTION_TYPES.map((k) => (
                          <label key={k} className="flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              className="size-4 accent-brand"
                              checked={gen.types.includes(k)}
                              onChange={(e) => setGen((g) => ({ ...g, types: e.target.checked ? [...g.types, k] : g.types.length > 1 ? g.types.filter((x) => x !== k) : g.types }))}
                            />
                            {t.types[k]}
                          </label>
                        ))}
                      </div>
                      <label className="flex items-center gap-2">
                        {t.count}
                        <NativeSelect value={String(gen.count)} onChange={(e) => setGen((g) => ({ ...g, count: Number(e.target.value) }))} className="h-8 w-20 rounded-xl">
                          {Array.from({ length: 10 }, (_, i) => (
                            <NativeSelectOption key={i} value={String(i + 1)}>
                              {i + 1}
                            </NativeSelectOption>
                          ))}
                        </NativeSelect>
                      </label>
                    </fieldset>
                  ) : null}
                  {m.id === lastId && step === 'settings' && exam ? <SettingsForm t={t} exam={exam} courses={options?.courses ?? []} busy={busy} onSave={saveSettings} onCancel={() => setStep('menu')} /> : null}
                  {m.id === lastId && step === 'menu' && exam ? (
                    <div className="flex flex-wrap gap-2">
                      {!published
                        ? QUESTION_TYPES.map((k) => {
                            const Ico = TYPE_ICON[k];
                            return (
                              <Button key={k} type="button" variant="outline" size="sm" className={pill} disabled={busy} onClick={() => (setQType(k), setStep('question'), push('assistant', t.fillQuestion))}>
                                <Ico aria-hidden="true" />
                                {t.add[k]}
                              </Button>
                            );
                          })
                        : null}
                      {!published ? (
                        <Button type="button" variant="outline" size="sm" className={pill} disabled={busy} onClick={() => (setStep('generate'), push('assistant', t.askGenerate))}>
                          <Sparkles aria-hidden="true" />
                          {t.generate}
                        </Button>
                      ) : null}
                      <Button type="button" variant="outline" size="sm" className={pill} disabled={busy} onClick={() => (setStep('settings'), push('assistant', published ? t.settingsPublished : t.settingsIntro))}>
                        <Settings2 aria-hidden="true" />
                        {t.settings}
                      </Button>
                      <Button type="button" variant="outline" size="sm" className={pill} disabled={busy || !exam.questions.length} onClick={() => router.push(`${base}/${exam.id}/preview`)}>
                        <Eye aria-hidden="true" />
                        {t.preview}
                      </Button>
                      {published ? (
                        <Button type="button" size="sm" className={pill} onClick={() => router.push(`${base}/${exam.id}`)}>
                          <BarChart3 aria-hidden="true" />
                          {t.results}
                        </Button>
                      ) : (
                        <Button type="button" size="sm" className={pill} disabled={busy} onClick={publish}>
                          <Send className="rtl:-scale-x-100" aria-hidden="true" />
                          {t.publish}
                        </Button>
                      )}
                    </div>
                  ) : null}
                </div>
              </ChatMessage>
            ),
          )}
          {waiting || step === 'loading' ? <ThinkingStatus label={waiting ?? t.loading} /> : null}
        </div>
      </div>
      {typing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            answer(input);
          }}
          className="m-3 mt-1 cursor-text rounded-[18px] border-[1.5px] border-input bg-panel p-2 shadow-brand transition-shadow focus-within:border-brand focus-within:ring-3 focus-within:ring-ring/30"
        >
          <label className="sr-only" htmlFor="m3-exam-composer">
            {placeholder}
          </label>
          <Textarea
            id="m3-exam-composer"
            ref={composer}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => submitOnEnter(e, () => answer(input))}
            enterKeyHint="send"
            rows={1}
            maxLength={2000}
            disabled={busy}
            placeholder={placeholder}
            className="max-h-[200px] min-h-0 resize-none overflow-y-auto border-0 bg-transparent px-2 py-1 text-[15px] shadow-none outline-none placeholder:text-subtle focus-visible:border-0 focus-visible:ring-0 focus-visible:outline-none disabled:bg-transparent disabled:opacity-100 dark:bg-transparent dark:disabled:bg-transparent"
          />
          <div className="flex items-center justify-end">
            <Button type="submit" size="icon-lg" disabled={busy || !input.trim()} aria-label={chat.send} className="rounded-full disabled:opacity-40">
              <Icon name="send" size={18} />
            </Button>
          </div>
        </form>
      ) : null}
    </div>
  );
}

/** Course link, deadline, time limit, attempts and who gets it. Published exams keep their course and audience. */
function SettingsForm({ t, exam, courses, busy, onSave, onCancel }: { t: T; exam: Exam; courses: ExamOptions['courses']; busy: boolean; onSave: (b: Record<string, unknown>) => void; onCancel: () => void }) {
  const [due, setDue] = useState(exam.dueAt ? toLocal(exam.dueAt) : '');
  const [limit, setLimit] = useState(exam.timeLimitMinutes ? String(exam.timeLimitMinutes) : '');
  const [attempts, setAttempts] = useState(String(exam.maxAttempts));
  const [courseId, setCourseId] = useState(exam.course?.id ?? '');
  const learners = courses.find((c) => c.id === courseId)?.learners ?? [];
  // No recipients stored means everyone in the course (later joiners too).
  const [picked, setPicked] = useState(() => new Set(exam.recipients.length ? exam.recipients.map((r) => r.id) : learners.map((l) => l.id)));
  const draft = exam.status === 'draft';
  const showAudience = draft && !exam.template && learners.length > 0;
  const all = picked.size === learners.length;
  return (
    <form
      className="flex flex-col gap-2.5 rounded-xl border border-line bg-panel p-3 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          dueAt: due ? new Date(due).toISOString() : null,
          timeLimitMinutes: limit ? Number(limit) : null,
          maxAttempts: Number(attempts) || 1,
          ...(draft && courseId !== (exam.course?.id ?? '') && { courseId: courseId || null }),
          ...(showAudience && { recipients: all ? [] : [...picked] }),
        });
      }}
    >
      {draft && courses.length ? (
        <label className="flex flex-col gap-1">
          <span className="text-xs text-ink-muted">{t.course}</span>
          <NativeSelect
            value={courseId}
            onChange={(e) => {
              setCourseId(e.target.value);
              setPicked(new Set(courses.find((c) => c.id === e.target.value)?.learners.map((l) => l.id)));
            }}
            className="h-9 w-full rounded-xl bg-white dark:bg-panel"
          >
            <NativeSelectOption value="">{t.noCourse}</NativeSelectOption>
            {courses.map((c) => (
              <NativeSelectOption key={c.id} value={c.id}>
                {c.title}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
      ) : null}
      <label className="flex flex-col gap-1">
        <span className="text-xs text-ink-muted">{t.dueAt}</span>
        <Input type="datetime-local" value={due} min={toLocal(new Date())} onChange={(e) => setDue(e.target.value)} className="h-9 rounded-xl bg-white dark:bg-panel" />
      </label>
      <div className="flex gap-2">
        <label className="flex flex-1 flex-col gap-1">
          <span className="text-xs text-ink-muted">{t.timeLimit}</span>
          <Input type="number" min={1} max={600} value={limit} placeholder={t.noLimit} onChange={(e) => setLimit(e.target.value)} className="h-9 rounded-xl bg-white dark:bg-panel" />
        </label>
        <label className="flex flex-1 flex-col gap-1">
          <span className="text-xs text-ink-muted">{t.attempts}</span>
          <Input type="number" min={draft ? 1 : exam.maxAttempts} max={20} value={attempts} required onChange={(e) => setAttempts(e.target.value)} className="h-9 rounded-xl bg-white dark:bg-panel" />
        </label>
      </div>
      {showAudience ? (
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1 text-xs text-ink-muted">{t.audience}</legend>
          <label className="flex items-center gap-2 font-medium">
            <input type="checkbox" className="size-4 accent-brand" checked={all} onChange={(e) => setPicked(new Set(e.target.checked ? learners.map((l) => l.id) : []))} />
            {t.everyone}
          </label>
          <div className="flex max-h-40 flex-col gap-1 overflow-y-auto ps-6">
            {learners.map((l) => (
              <label key={l.id} className="flex items-center gap-2">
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
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy || (showAudience && picked.size === 0)} className="rounded-full">
          <Check aria-hidden="true" />
          {t.save}
        </Button>
        <Button type="button" size="sm" variant="outline" disabled={busy} className="rounded-full" onClick={onCancel}>
          <SkipForward className="rtl:-scale-x-100" aria-hidden="true" />
          {t.cancel}
        </Button>
      </div>
    </form>
  );
}
