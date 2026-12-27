'use client';

import { ArrowLeft, CheckCircle2, ClipboardList, Loader2, Lock, PenLine, Plus, Send, Sparkles, Trash2, Undo2, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import type { Dictionary } from '@/i18n/get-dictionary';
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

/** Full editor for one assessment: details, questions with answer keys, publish. */
export function AssessmentEditor({ t, backHref, initial }: { t: T; backHref: string; initial: { assessment: Assessment; questions: AssessmentQuestion[] } }) {
  const a = t.assess;
  const [data, setData] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [newType, setNewType] = useState<AssessmentQType>('multiple_choice');
  const { assessment, questions } = data;
  const [meta, setMeta] = useState({ title: assessment.title, instructions: assessment.instructions });
  const reload = useCallback(async () => setData(await bff(`/assessments/${assessment.id}`, assessmentDetailSchema)), [assessment.id]);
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
  const published = assessment.status === 'published';

  return (
    <div className="flex flex-col gap-4">
      <Link href={backHref} className="flex items-center gap-1 self-start text-sm text-subtle hover:underline">
        <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden="true" />
        {a.backToLesson}
      </Link>

      <div className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-card">
        <div className="flex flex-wrap items-center gap-2">
          <Badge className={assessment.source === 'ai' ? 'bg-violet-soft text-violet' : 'bg-field text-ink-muted'}>{a.source[assessment.source]}</Badge>
          <Badge className={STATUS_TONE[assessment.status]}>{a.status[assessment.status]}</Badge>
          <span className="text-xs text-subtle">
            {questions.length} {a.questions} · {questions.reduce((n, q) => n + q.points, 0)} {a.points}
          </span>
          <span className="ms-auto">
            <SaveState t={t} state={metaState} />
          </span>
          <Button
            type="button"
            disabled={busy}
            variant={published ? 'outline' : 'default'}
            onClick={() => void run(() => bff(`/assessments/${assessment.id}`, assessmentSchema, { method: 'PATCH', body: { status: published ? 'draft' : 'published' } }))}
            className="rounded-xl"
          >
            {published ? <Undo2 aria-hidden="true" /> : <Send className="rtl:-scale-x-100" aria-hidden="true" />}
            {published ? a.unpublish : a.publish}
          </Button>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="as-title">{a.titleLabel}</Label>
          <Input id="as-title" maxLength={200} value={meta.title} onChange={(e) => setMeta((m) => ({ ...m, title: e.target.value }))} className={field} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="as-ins">{a.instructions}</Label>
          <Textarea id="as-ins" rows={2} maxLength={4000} value={meta.instructions} onChange={(e) => setMeta((m) => ({ ...m, instructions: e.target.value }))} className={field} />
        </div>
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

      {questions.length ? (
        <ol className="flex flex-col gap-3">
          {questions.map((q, i) => (
            <QuestionCard key={q.id} t={t} index={i} question={q} onDelete={() => void run(() => bff(`/assessment-questions/${q.id}`, z.unknown(), { method: 'DELETE' }))} onSaved={(next) => setData((d) => ({ ...d, questions: d.questions.map((x) => (x.id === next.id ? next : x)), assessment: { ...d.assessment, status: d.assessment.status === 'published' ? 'draft' : d.assessment.status } }))} />
          ))}
        </ol>
      ) : (
        <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-subtle">{a.noQuestions}</p>
      )}

      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-dashed border-line p-3">
        <NativeSelect aria-label={a.types} value={newType} onChange={(e) => setNewType(e.target.value as AssessmentQType)} className="rounded-lg">
          {ASSESSMENT_Q_TYPES.map((ty) => (
            <NativeSelectOption key={ty} value={ty}>
              {a.qtype[ty]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <Button type="button" variant="outline" disabled={busy} onClick={() => void run(() => bff(`/assessments/${assessment.id}/questions`, assessmentQuestionSchema, { method: 'POST', body: { type: newType } }))} className="rounded-xl">
          <Plus aria-hidden="true" />
          {a.addQuestion}
        </Button>
      </div>
    </div>
  );
}

function QuestionCard({ t, index, question, onDelete, onSaved }: { t: T; index: number; question: AssessmentQuestion; onDelete: () => void; onSaved: (q: AssessmentQuestion) => void }) {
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
  const uid = `q-${q.id}`;

  return (
    <li className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-card">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex size-7 items-center justify-center rounded-lg bg-brand-soft text-sm font-semibold text-brand">{index + 1}</span>
        <NativeSelect aria-label={a.types} value={q.type} onChange={(e) => setType(e.target.value as AssessmentQType)} size="sm" className="rounded-lg">
          {ASSESSMENT_Q_TYPES.map((ty) => (
            <NativeSelectOption key={ty} value={ty}>
              {a.qtype[ty]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <Label className="font-normal leading-[inherit] select-auto flex items-center gap-1.5 text-sm">
          {a.points}
          <Input type="number" min={0} max={100} value={q.points} onChange={(e) => setQ((x) => ({ ...x, points: Math.min(100, Math.max(0, Number(e.target.value) || 0)) }))} className="h-8 w-16 rounded-lg" />
        </Label>
        <span className="ms-auto">
          <SaveState t={t} state={state} />
        </span>
        <Button type="button" variant="ghost" size="icon-sm" onClick={() => confirm(a.deleteQuestion) && onDelete()} aria-label={a.deleteQuestion} title={a.deleteQuestion} className="text-danger hover:bg-danger-soft hover:text-danger">
          <Trash2 aria-hidden="true" />
        </Button>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${uid}-p`}>{a.prompt}</Label>
        <Textarea id={`${uid}-p`} rows={2} maxLength={4000} value={q.prompt} onChange={(e) => setQ((x) => ({ ...x, prompt: e.target.value }))} className={field} dir="auto" />
      </div>
      {choice ? (
        <fieldset className="flex flex-col gap-2 rounded-xl border border-amber/40 bg-amber-soft/40 p-3">
          <legend className="px-1 text-sm font-medium">{a.correct}</legend>
          {(q.options ?? []).map((o, i) => (
            <div key={o.id} className="flex items-center gap-2">
              <input type="radio" name={`${uid}-c`} className="size-4 accent-[var(--color-success)]" checked={q.correctOptionId === o.id} onChange={() => setQ((x) => ({ ...x, correctOptionId: o.id }))} aria-label={`${a.correct}: ${q.type === 'true_false' ? (o.id === 'true' ? a.true : a.false) : o.text || i + 1}`} />
              {q.type === 'true_false' ? (
                <span className="text-sm">{o.id === 'true' ? a.true : a.false}</span>
              ) : (
                <>
                  <Input value={o.text} maxLength={500} onChange={(e) => setQ((x) => ({ ...x, options: (x.options ?? []).map((y) => (y.id === o.id ? { ...y, text: e.target.value } : y)) }))} className="h-9 flex-1 rounded-lg bg-white" dir="auto" aria-label={`${a.qtype.multiple_choice} ${i + 1}`} />
                  <Button type="button" variant="ghost" size="icon-xs" disabled={(q.options?.length ?? 0) <= 2} onClick={() => setQ((x) => ({ ...x, options: (x.options ?? []).filter((y) => y.id !== o.id), correctOptionId: x.correctOptionId === o.id ? null : x.correctOptionId }))} aria-label={a.deleteQuestion}>
                    <X aria-hidden="true" />
                  </Button>
                </>
              )}
              {q.correctOptionId === o.id ? <CheckCircle2 className="size-4 text-success" aria-hidden="true" /> : null}
            </div>
          ))}
          {q.type === 'multiple_choice' && (q.options?.length ?? 0) < 8 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="self-start rounded-lg"
              onClick={() => setQ((x) => ({ ...x, options: [...(x.options ?? []), { id: crypto.randomUUID().slice(0, 8), text: '' }] }))}
            >
              <Plus aria-hidden="true" />
              {a.addOption}
            </Button>
          ) : null}
        </fieldset>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${uid}-e`} className="flex items-center gap-1.5">
          <Lock className="size-3.5" aria-hidden="true" />
          {a.expected}
        </Label>
        <Textarea id={`${uid}-e`} rows={2} maxLength={4000} value={q.expectedAnswer ?? ''} onChange={(e) => setQ((x) => ({ ...x, expectedAnswer: e.target.value || null }))} className={`${field} border-amber/40 bg-amber-soft/30`} dir="auto" />
      </div>
      {!choice ? (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${uid}-r`} className="flex items-center gap-1.5">
            <Lock className="size-3.5" aria-hidden="true" />
            {a.rubric}
          </Label>
          <Textarea id={`${uid}-r`} rows={2} maxLength={4000} value={q.rubric ?? ''} onChange={(e) => setQ((x) => ({ ...x, rubric: e.target.value || null }))} className={`${field} border-amber/40 bg-amber-soft/30`} dir="auto" />
        </div>
      ) : null}
    </li>
  );
}
