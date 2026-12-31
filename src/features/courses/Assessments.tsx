'use client';

import { ArrowLeft, ChevronRight, ClipboardList, Loader2, Lock, Minus, PenLine, Plus, Sparkles, Trash2, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import type { Dictionary } from '@/i18n/get-dictionary';
import { cn } from '@/lib/utils';
import { bff, ClientApiError } from './client-api';
import { errText, SaveState, useAutosave } from './CourseForms';
import {
  ASSESSMENT_Q_TYPES,
  assessmentDetailSchema,
  assessmentListSchema,
  assessmentQuestionSchema,
  assessmentSchema,
  type Assessment,
  type AssessmentQType,
  type AssessmentQuestion,
  type Lesson,
} from './types';

type T = Dictionary['courses'];
const STATUS_TONE: Record<Assessment['status'], string> = {
  generating: 'bg-brand-soft text-brand',
  draft: 'bg-field text-ink-muted',
  published: 'bg-success-soft text-success',
  failed: 'bg-danger-soft text-danger',
};
const field = 'rounded-xl';

/** A lesson's assessments. Nothing is created without an explicit teacher action. */
export function LessonAssessments({ t, lang, courseId, lesson }: { t: T; lang: string; courseId: string; lesson: Lesson }) {
  const a = t.assess;
  const router = useRouter();
  const [items, setItems] = useState<Assessment[] | null>(null);
  const [mode, setMode] = useState<'none' | 'ai' | 'manual'>('none');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [instructions, setInstructions] = useState('');
  const [count, setCount] = useState(8);
  const [types, setTypes] = useState<AssessmentQType[]>(['multiple_choice', 'true_false', 'short_answer']);
  const [title, setTitle] = useState('');

  const load = useCallback(async () => {
    setItems((await bff(`/lessons/${lesson.id}/assessments`, assessmentListSchema)).items);
  }, [lesson.id]);
  useEffect(() => {
    let live = true;
    bff(`/lessons/${lesson.id}/assessments`, assessmentListSchema).then(
      (r) => {
        if (live) setItems(r.items);
      },
      () => {
        if (live) setItems([]);
      },
    );
    return () => {
      live = false;
    };
  }, [lesson.id]);
  const generating = items?.some((x) => x.status === 'generating') ?? false;
  useEffect(() => {
    if (!generating) return;
    const h = setInterval(() => void load(), 2500);
    return () => clearInterval(h);
  }, [generating, load]);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await load();
      return true;
    } catch (e) {
      setError(errText(t, e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  const generate = (body: { instructions: string; title?: string; questionCount?: number; types?: AssessmentQType[] }) =>
    run(() => bff(`/lessons/${lesson.id}/assessments/generate`, assessmentSchema, { method: 'POST', body, headers: { 'idempotency-key': `asm-${lesson.id}-${Date.now()}` } }));

  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-card" aria-labelledby={`assess-${lesson.id}`}>
      <div className="flex items-center gap-2">
        <ClipboardList className="size-4 text-subtle" aria-hidden="true" />
        <h2 id={`assess-${lesson.id}`} className="font-semibold">
          {a.title}
        </h2>
      </div>
      <p className="text-sm text-subtle">{a.hint}</p>
      {error ? (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ) : null}

      {items === null ? (
        <Loader2 className="size-5 animate-spin self-center text-subtle" aria-hidden="true" />
      ) : items.length ? (
        <ul className="flex flex-col gap-2">
          {items.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-line p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{x.title}</p>
                <p className="text-xs text-subtle">
                  {x.questionCount} {a.questions}
                  {x.status === 'failed' && x.lastError ? ` · ${errText(t, new ClientApiError(422, x.lastError))}` : ''}
                </p>
              </div>
              <Badge className={x.source === 'ai' ? 'bg-violet-soft text-violet' : 'bg-field text-ink-muted'}>{a.source[x.source]}</Badge>
              <Badge className={STATUS_TONE[x.status]}>
                {x.status === 'generating' ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
                {a.status[x.status]}
              </Badge>
              {x.status !== 'generating' ? (
                <Link href={`/${lang}/teacher/courses/${courseId}/assessments/${x.id}`} className={`${buttonVariants({ variant: 'outline', size: 'sm' })} rounded-lg`}>
                  <PenLine aria-hidden="true" />
                  {a.open}
                </Link>
              ) : null}
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={busy || x.status === 'generating'}
                onClick={() => {
                  if (confirm(a.confirmDelete)) void run(() => bff(`/assessments/${x.id}`, z.unknown(), { method: 'DELETE' }));
                }}
                aria-label={`${a.delete}: ${x.title}`}
                title={a.delete}
                className="text-danger hover:bg-danger-soft hover:text-danger"
              >
                <Trash2 aria-hidden="true" />
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-subtle">{a.none}</p>
      )}

      {lesson.suggestedAssessments.length ? (
        <div className="flex flex-col gap-1.5">
          <p className="text-sm font-medium">{a.suggestions}</p>
          <ul className="flex flex-wrap gap-2">
            {lesson.suggestedAssessments.map((s) => (
              <li key={s}>
                <Button variant="ghost"
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (confirm(a.confirmSuggestion.replace('{s}', s))) void generate({ instructions: s, title: s.slice(0, 200) });
                  }}
                  className="flex h-auto items-center justify-start gap-1.5 rounded-full border border-dashed border-violet/40 px-3 py-1.5 text-start text-sm font-normal whitespace-normal hover:bg-violet-soft disabled:opacity-50"
                  title={a.useSuggestion}
                >
                  <Sparkles className="size-3.5 flex-none text-violet" aria-hidden="true" />
                  {s}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {mode === 'ai' ? (
        <form
          className="flex flex-col gap-3 rounded-xl bg-field p-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await generate({ instructions, questionCount: count, types })) {
              setMode('none');
              setInstructions('');
            }
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`ai-ins-${lesson.id}`}>{a.instructions}</Label>
            <Textarea id={`ai-ins-${lesson.id}`} rows={3} maxLength={4000} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder={a.instructionsPh} className={`${field} bg-white`} />
          </div>
          <div className="flex flex-wrap items-end gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`ai-n-${lesson.id}`}>{a.count}</Label>
              <Input id={`ai-n-${lesson.id}`} type="number" min={1} max={30} value={count} onChange={(e) => setCount(Math.min(30, Math.max(1, Number(e.target.value) || 1)))} className={`${field} w-24 bg-white`} />
            </div>
            <fieldset className="flex flex-wrap gap-3">
              <legend className="mb-1.5 text-sm font-medium">{a.types}</legend>
              {ASSESSMENT_Q_TYPES.map((ty) => (
                <Label key={ty} className="font-normal leading-[inherit] select-auto flex items-center gap-1.5 text-sm">
                  <input type="checkbox" className="size-4 accent-[var(--color-brand)]" checked={types.includes(ty)} onChange={(e) => setTypes((v) => (e.target.checked ? [...v, ty] : v.filter((x) => x !== ty)))} />
                  {a.qtype[ty]}
                </Label>
              ))}
            </fieldset>
          </div>
          <div className="flex gap-2">
            <Button type="submit" disabled={busy || !types.length} className="rounded-xl">
              {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
              {a.generate}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setMode('none')} className="rounded-xl">
              <X aria-hidden="true" />
              {a.cancel}
            </Button>
          </div>
        </form>
      ) : mode === 'manual' ? (
        <form
          className="flex flex-wrap items-end gap-2 rounded-xl bg-field p-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError(null);
            try {
              const created = await bff(`/lessons/${lesson.id}/assessments`, assessmentSchema, { method: 'POST', body: { title } });
              router.push(`/${lang}/teacher/courses/${courseId}/assessments/${created.id}`);
            } catch (err) {
              setError(errText(t, err));
              setBusy(false);
            }
          }}
        >
          <div className="flex min-w-60 flex-1 flex-col gap-1.5">
            <Label htmlFor={`m-title-${lesson.id}`}>{a.titleLabel}</Label>
            <Input id={`m-title-${lesson.id}`} required minLength={2} maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={a.titlePh} className={`${field} bg-white`} />
          </div>
          <Button type="submit" disabled={busy || title.trim().length < 2} className="rounded-xl">
            {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Plus aria-hidden="true" />}
            {a.create}
          </Button>
          <Button type="button" variant="ghost" onClick={() => setMode('none')} className="rounded-xl">
            <X aria-hidden="true" />
            {a.cancel}
          </Button>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => setMode('ai')} className="rounded-xl">
            <Sparkles aria-hidden="true" />
            {a.createAi}
          </Button>
          <Button type="button" variant="outline" onClick={() => setMode('manual')} className="rounded-xl">
            <PenLine aria-hidden="true" />
            {a.createManual}
          </Button>
        </div>
      )}
    </section>
  );
}

/** Full editor for one assessment: details and questions with answer keys (it is published with its course). */
export function AssessmentEditor({ t, backHref, initial }: { t: T; /** Omitted when the lesson tabs are shown above. */ backHref?: string; initial: { assessment: Assessment; questions: AssessmentQuestion[] } }) {
  const a = t.assess;
  const [data, setData] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { assessment, questions } = data;
  const [meta, setMeta] = useState({ title: assessment.title, instructions: assessment.instructions });
  const reload = useCallback(async () => setData(await bff(`/assessments/${assessment.id}`, assessmentDetailSchema)), [assessment.id]);
  // Questions are written by a background job: keep checking until it is done, so they show without a refresh.
  const writing = assessment.status === 'generating';
  useEffect(() => {
    if (!writing) return;
    const h = setInterval(() => void reload().catch(() => {}), 2500);
    return () => clearInterval(h);
  }, [writing, reload]);
  // Written, or edited after going live: it is now a draft waiting for the course save, so the save bar updates.
  const router = useRouter();
  const was = useRef(assessment.status);
  useEffect(() => {
    if (assessment.status === 'draft' && was.current !== 'draft') router.refresh();
    was.current = assessment.status;
  }, [assessment.status, router]);
  const metaState = useAutosave(meta, async (v) => {
    if (v.title.trim().length < 2) return;
    const next = await bff(`/assessments/${assessment.id}`, assessmentSchema, { method: 'PATCH', body: v });
    setData((d) => ({ ...d, assessment: next }));
  });

  async function run(fn: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await reload();
    } catch (e) {
      setError(errText(t, e));
    } finally {
      setBusy(false);
    }
  }

  const [sel, setSel] = useState(0);
  const current = Math.min(sel, questions.length - 1);
  const addQuestion = () =>
    run(async () => {
      await bff(`/assessments/${assessment.id}/questions`, assessmentQuestionSchema, { method: 'POST', body: { type: 'multiple_choice' } });
      setSel(questions.length);
    });

  return (
    <div className="@container flex flex-col gap-4">
      {backHref ? (
        <Link href={backHref} className="flex items-center gap-1.5 self-start text-[13px] text-brand hover:underline">
          <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden="true" />
          {a.backToLesson}
        </Link>
      ) : null}

      <div className="flex flex-col gap-2.5 rounded-2xl border border-[#EFE6D4] bg-white p-4 dark:border-line dark:bg-panel">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className={assessment.source === 'ai' ? 'bg-violet-soft text-violet' : 'bg-field text-ink-muted'}>{a.source[assessment.source]}</Badge>
          <Badge className={STATUS_TONE[assessment.status]}>{a.status[assessment.status]}</Badge>
          <span className="text-[12.5px] text-subtle">
            {questions.length} {a.questions} · {questions.reduce((n, q) => n + q.points, 0)} {a.points}
          </span>
          <span className="ms-auto">
            <SaveState t={t} state={metaState} />
          </span>
          {/* No per-exam publish: complete exams go live when the course is published or saved (CourseSaveBar). */}
        </div>
        <Label htmlFor="as-title" className="sr-only">{a.titleLabel}</Label>
        <Input id="as-title" maxLength={200} value={meta.title} onChange={(e) => setMeta((m) => ({ ...m, title: e.target.value }))} className="-mx-2 h-auto border-transparent px-2 py-1 text-[17px] leading-snug font-bold shadow-none hover:border-line focus-visible:border-ring md:text-[17px] dark:bg-transparent" dir="auto" />
        <Label htmlFor="as-ins" className="sr-only">{a.instructions}</Label>
        <Textarea id="as-ins" rows={1} maxLength={4000} value={meta.instructions} placeholder={a.instructions} onChange={(e) => setMeta((m) => ({ ...m, instructions: e.target.value }))} className="-mx-2 min-h-0 border-transparent px-2 py-1 text-[13px] text-ink-muted shadow-none hover:border-line focus-visible:border-ring dark:bg-transparent" dir="auto" />
        <p className="flex items-center gap-1.5 text-xs text-subtle">
          <Lock className="size-3.5" aria-hidden="true" />
          {a.privateNote}
        </p>
      </div>

      {error ? (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
          {error}
        </p>
      ) : null}

      {/* Outline + editor: every question in a short list, the picked one in its editor. */}
      <div className="grid items-start gap-3 @[34rem]:grid-cols-[176px_minmax(0,1fr)]">
        <ol className="flex flex-col gap-0.5 rounded-[14px] bg-[#F3ECDF] p-1.5 dark:bg-surface">
          {questions.map((q, i) => (
            <li key={q.id}>
              <button
                type="button"
                aria-current={i === current ? 'true' : undefined}
                onClick={() => setSel(i)}
                className={cn('flex w-full items-center gap-2 rounded-[11px] px-2.5 py-2 text-start focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none', i === current ? 'bg-white ring-[1.5px] ring-brand dark:bg-panel' : 'hover:bg-white/50')}
              >
                <span className={cn('w-[5px] self-stretch rounded-[3px]', STRIPES[i % STRIPES.length])} aria-hidden="true" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <strong className="truncate text-[12.5px] font-semibold" dir="auto">
                    Q{i + 1} · {q.prompt || a.qtype[q.type]}
                  </strong>
                  <span className="truncate text-[11px] text-subtle">
                    {a.qtype[q.type]} · {a.ptsShort.replace('{n}', String(q.points))}
                  </span>
                </span>
              </button>
            </li>
          ))}
          <li>
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void addQuestion()} className="h-9 w-full justify-start px-2.5 text-xs text-brand hover:bg-white/60">
              <Plus aria-hidden="true" />
              {a.addQuestion}
            </Button>
          </li>
        </ol>
        {questions.length ? (
          // All stay mounted (only the picked one shows) so a question left mid-edit still autosaves.
          questions.map((q, i) => (
            <QuestionCard
              key={q.id}
              t={t}
              index={i}
              total={questions.length}
              hidden={i !== current}
              question={q}
              onNext={i < questions.length - 1 ? () => setSel(i + 1) : undefined}
              onDelete={() => void run(() => bff(`/assessment-questions/${q.id}`, z.unknown(), { method: 'DELETE' }))}
              onSaved={(next) => setData((d) => ({ ...d, questions: d.questions.map((x) => (x.id === next.id ? next : x)), assessment: { ...d.assessment, status: d.assessment.status === 'published' ? 'draft' : d.assessment.status } }))}
            />
          ))
        ) : (
          <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-subtle">{a.noQuestions}</p>
        )}
      </div>
    </div>
  );
}

/** Outline stripe colours, in turn. */
const STRIPES = ['bg-brand', 'bg-[#7C5CD6]', 'bg-amber', 'bg-[#2E7D4F]', 'bg-[#C23B2E]', 'bg-[#1A8FA0]'];

function QuestionCard({ t, index, total, hidden, question, onDelete, onSaved, onNext }: { t: T; index: number; total: number; hidden: boolean; question: AssessmentQuestion; onDelete: () => void; onSaved: (q: AssessmentQuestion) => void; onNext?: () => void }) {
  const a = t.assess;
  const [q, setQ] = useState(question);
  const state = useAutosave(q, async (v) => {
    const { id, prompt, options, points, correctOptionId, expectedAnswer, rubric, type } = v;
    onSaved(await bff(`/assessment-questions/${id}`, assessmentQuestionSchema, { method: 'PATCH', body: { type, prompt, options, points, correctOptionId, expectedAnswer, rubric } }));
  });
  const choice = q.type === 'multiple_choice' || q.type === 'true_false';
  const setType = (type: AssessmentQType) =>
    setQ((x) => ({
      ...x,
      type,
      ...(type === 'true_false' && { options: [{ id: 'true', text: '✓' }, { id: 'false', text: '✗' }], correctOptionId: null }),
      ...(type === 'multiple_choice' && x.type !== 'multiple_choice' && { options: [{ id: 'a', text: '' }, { id: 'b', text: '' }], correctOptionId: null }),
      ...((type === 'short_answer' || type === 'essay') && { options: null, correctOptionId: null }),
    }));
  const setPoints = (n: number) => setQ((x) => ({ ...x, points: Math.min(100, Math.max(0, n)) }));
  const uid = `q-${q.id}`;
  const keyBox = 'flex flex-col gap-1.5 rounded-xl border border-dashed border-[#E9D8B4] bg-[#FBF6EC] px-3 py-2.5 dark:border-amber/40 dark:bg-amber/10';
  const keyLabel = 'flex items-center gap-1.5 text-xs font-semibold text-[#7A4E06] dark:text-amber';
  const keyText = 'min-h-0 rounded-lg border-transparent bg-transparent px-0 py-0 text-[13px] leading-normal shadow-none focus-visible:ring-0 dark:bg-transparent';

  return (
    <section hidden={hidden} aria-label={`Q${index + 1}`} className="flex min-w-0 flex-col gap-2.5 rounded-2xl border border-[#EFE6D4] bg-white p-3.5 dark:border-line dark:bg-panel">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex size-7 flex-none items-center justify-center rounded-[9px] bg-[#E7EEFC] text-[13px] font-bold text-[#1A45AA] tabular-nums dark:bg-brand/20 dark:text-brand">{index + 1}</span>
        <NativeSelect aria-label={a.types} value={q.type} onChange={(e) => setType(e.target.value as AssessmentQType)} size="sm" className="[&_select]:rounded-[9px]">
          {ASSESSMENT_Q_TYPES.map((ty) => (
            <NativeSelectOption key={ty} value={ty}>
              {a.qtype[ty]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <span role="group" aria-label={a.points} className="inline-flex h-[30px] items-center overflow-hidden rounded-[9px] border border-[#DFE4EC] dark:border-line">
          <Button type="button" variant="ghost" size="icon-xs" aria-label={a.fewerPoints} title={a.fewerPoints} disabled={q.points <= 0} onClick={() => setPoints(q.points - 1)} className="h-full w-[26px] rounded-none text-ink-muted">
            <Minus aria-hidden="true" />
          </Button>
          <Input type="number" min={0} max={100} value={q.points} aria-label={a.points} onChange={(e) => setPoints(Number(e.target.value) || 0)} className="h-full w-10 rounded-none border-y-0 border-[#EEF0F4] px-1 text-center text-[13px] font-semibold shadow-none [appearance:textfield] focus-visible:ring-0 md:text-[13px] dark:border-line [&::-webkit-inner-spin-button]:appearance-none" />
          <Button type="button" variant="ghost" size="icon-xs" aria-label={a.morePoints} title={a.morePoints} disabled={q.points >= 100} onClick={() => setPoints(q.points + 1)} className="h-full w-[26px] rounded-none text-ink-muted">
            <Plus aria-hidden="true" />
          </Button>
        </span>
        <span className="ms-auto">
          <SaveState t={t} state={state} />
        </span>
        <Button type="button" variant="ghost" size="icon-sm" onClick={() => confirm(a.deleteQuestion) && onDelete()} aria-label={a.deleteQuestion} title={a.deleteQuestion} className="size-[30px] rounded-lg text-danger hover:bg-danger-soft hover:text-danger">
          <Trash2 aria-hidden="true" />
        </Button>
      </div>
      <Label htmlFor={`${uid}-p`} className="sr-only">{a.prompt}</Label>
      <Textarea id={`${uid}-p`} rows={2} maxLength={4000} value={q.prompt} placeholder={a.prompt} onChange={(e) => setQ((x) => ({ ...x, prompt: e.target.value }))} className="rounded-[11px] border-[#E3DCCD] text-sm leading-normal font-medium dark:border-line" dir="auto" />
      {choice ? (
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-[11.5px] font-semibold tracking-[.06em] text-subtle">
            <span className="uppercase">{a.answers}</span> · {a.tapToMark}
          </legend>
          {(q.options ?? []).map((o, i) => {
            const on = q.correctOptionId === o.id;
            const name = q.type === 'true_false' ? (o.id === 'true' ? a.true : a.false) : o.text || String(i + 1);
            return (
              <Label key={o.id} className={cn('flex cursor-pointer items-center gap-2.5 rounded-[11px] px-2.5 py-1.5 font-normal', on ? 'bg-[#E4F4E9] shadow-[inset_0_0_0_1.5px_#9FD2B1] dark:bg-success/15' : 'border border-[#E6E9EF] bg-white dark:border-line dark:bg-panel')}>
                {/* Native radio, drawn as the design's ring: tapping the row marks the right answer. */}
                <input type="radio" name={`${uid}-c`} checked={on} onChange={() => setQ((x) => ({ ...x, correctOptionId: o.id }))} aria-label={`${a.correct}: ${name}`} className="size-[18px] flex-none cursor-pointer appearance-none rounded-full border-[1.5px] border-[#B8C0CC] checked:border-0 checked:bg-[#2E7D4F] checked:shadow-[inset_0_0_0_4px_#E4F4E9] focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none" />
                {q.type === 'true_false' ? (
                  <span className={cn('flex-1 text-[13px]', on && 'font-semibold text-[#134D29] dark:text-success')}>{name}</span>
                ) : (
                  <Input value={o.text} maxLength={500} onChange={(e) => setQ((x) => ({ ...x, options: (x.options ?? []).map((y) => (y.id === o.id ? { ...y, text: e.target.value } : y)) }))} className={cn('h-8 flex-1 border-transparent bg-transparent px-1 text-[13px] shadow-none focus-visible:border-ring md:text-[13px] dark:bg-transparent', on && 'font-semibold text-[#134D29] dark:text-success')} dir="auto" aria-label={`${a.qtype.multiple_choice} ${i + 1}`} />
                )}
                {on ? (
                  <span className="flex-none text-[11px] font-bold tracking-[.04em] text-[#1C6B3A] uppercase dark:text-success">{a.correctTag}</span>
                ) : q.type === 'multiple_choice' ? (
                  <Button type="button" variant="ghost" size="icon-xs" disabled={(q.options?.length ?? 0) <= 2} onClick={() => setQ((x) => ({ ...x, options: (x.options ?? []).filter((y) => y.id !== o.id), correctOptionId: x.correctOptionId === o.id ? null : x.correctOptionId }))} aria-label={`${a.removeOption}: ${name}`} title={a.removeOption} className="text-subtle">
                    <X aria-hidden="true" />
                  </Button>
                ) : null}
              </Label>
            );
          })}
          {q.type === 'multiple_choice' && (q.options?.length ?? 0) < 8 ? (
            <Button type="button" variant="ghost" size="sm" className="self-start px-1.5 text-xs text-brand" onClick={() => setQ((x) => ({ ...x, options: [...(x.options ?? []), { id: crypto.randomUUID().slice(0, 8), text: '' }] }))}>
              <Plus aria-hidden="true" />
              {a.addOption}
            </Button>
          ) : null}
        </fieldset>
      ) : null}
      <div className={keyBox}>
        <Label htmlFor={`${uid}-e`} className={keyLabel}>
          <Lock className="size-3.5" aria-hidden="true" />
          {a.expected} · {a.teachersOnly}
        </Label>
        <Textarea id={`${uid}-e`} rows={2} maxLength={4000} value={q.expectedAnswer ?? ''} onChange={(e) => setQ((x) => ({ ...x, expectedAnswer: e.target.value || null }))} className={keyText} dir="auto" />
      </div>
      {!choice ? (
        <div className={keyBox}>
          <Label htmlFor={`${uid}-r`} className={keyLabel}>
            <Lock className="size-3.5" aria-hidden="true" />
            {a.rubric} · {a.teachersOnly}
          </Label>
          <Textarea id={`${uid}-r`} rows={2} maxLength={4000} value={q.rubric ?? ''} onChange={(e) => setQ((x) => ({ ...x, rubric: e.target.value || null }))} className={keyText} dir="auto" />
        </div>
      ) : null}
      <div className="flex items-center gap-2">
        <span className="flex-1" />
        <span className="text-[12.5px] text-subtle tabular-nums">{a.position.replace('{n}', String(index + 1)).replace('{total}', String(total))}</span>
        {onNext ? (
          <Button type="button" onClick={onNext} className="h-8 rounded-[10px]">
            <ChevronRight className="rtl:-scale-x-100" aria-hidden="true" />
            {t.next}
          </Button>
        ) : null}
      </div>
    </section>
  );
}
