'use client';

import { ArrowDown, ArrowUp, Check, ChevronDown, Copy, Pencil, Play, Save, Scale, Send, Sparkles, Trash2, Undo2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition, type ReactNode } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { bff, ClientApiError } from '@/features/courses/client-api';
import type { Dictionary } from '@/i18n/get-dictionary';
import { QuestionForm, type QuestionBody } from './QuestionForm';
import { attemptSchema, examSchema, marks, reviewSchema, type Exam, type TeacherQuestion } from './schemas';
import { Label } from '@/components/ui/label';

type T = Dictionary['exams'];
const errText = (t: T, e: unknown) => (e instanceof ClientApiError ? (t.errors as Record<string, string>)[e.code] : undefined) ?? t.failed;

/** Runs one request at a time, refreshes the server data after, and keeps the error to show. */
function useAction(t: T) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const act = (fn: () => Promise<unknown>, then?: (r: unknown) => void) =>
    start(async () => {
      setError(null);
      try {
        const r = await fn();
        if (then) then(r);
        else router.refresh();
      } catch (e) {
        setError(errText(t, e));
      }
    });
  return { pending, error, act, router };
}

const Err = ({ text }: { text: string | null }) =>
  text ? (
    <p role="alert" className="text-sm text-destructive" dir="auto">
      {text}
    </p>
  ) : null;

const LETTERS = 'ABCDEFGH';
const badge = 'inline-flex h-[22px] items-center rounded-md px-2 text-[11.5px] font-medium';

/** A question with its key, as the teacher sees it: tags and marks on top, lettered answers with the right one in green. */
export function QuestionCard({ t, q, lessonTitle, actions }: { t: T; q: TeacherQuestion; lessonTitle?: string; actions?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2.5">
      <div className="flex items-start gap-2">
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <span className="text-[12.5px] font-bold">Q{q.position + 1}</span>
          <span className={`${badge} bg-field text-ink-muted`}>{t.types[q.type]}</span>
          {q.topic ? (
            <span className={`${badge} bg-brand-soft text-brand-strong`} dir="auto">
              #{q.topic}
            </span>
          ) : null}
          {lessonTitle ? (
            <span className={`${badge} bg-field text-ink-muted`} dir="auto">
              {lessonTitle}
            </span>
          ) : null}
          {q.source === 'ai' ? (
            <span className="inline-flex items-center gap-0.5 text-[11.5px] text-violet">
              <Sparkles className="size-3" aria-hidden="true" />
              {t.aiWritten}
            </span>
          ) : null}
        </span>
        <span className="inline-flex h-[26px] flex-none items-center rounded-lg bg-amber-soft px-2 text-xs font-semibold text-[#7A4E06] dark:text-amber">{t.marksN.replace('{n}', String(q.marks))}</span>
        {actions}
      </div>
      <p className="text-[15px] font-semibold whitespace-pre-wrap" dir="auto">
        {q.prompt}
      </p>
      {q.options ? (
        <ul className="grid gap-1.5 sm:grid-cols-2">
          {q.options.map((o, i) => {
            const right = o.id === q.correctOptionId;
            return (
              <li key={o.id} className={`flex min-h-[34px] items-center gap-2 rounded-[10px] px-2.5 py-1 text-[13px] ${right ? 'bg-success-soft font-semibold text-success' : 'bg-field text-ink-muted'}`} dir="auto">
                <span className={`grid size-5 flex-none place-items-center rounded-md text-[11px] font-bold ${right ? 'bg-success text-white' : 'border border-line bg-white text-ink-muted dark:bg-panel'}`}>
                  {right ? <Check className="size-3" aria-label={t.correct} /> : LETTERS[i]}
                </span>
                {o.text}
              </li>
            );
          })}
        </ul>
      ) : null}
      {q.pairs ? (
        <ul className="grid gap-1.5 sm:grid-cols-2">
          {q.pairs.map((p, i) => (
            <li key={i} className="flex min-h-[34px] items-center gap-2 rounded-[10px] bg-field px-2.5 py-1 text-[13px]" dir="auto">
              {p.left} <span className="text-subtle">↔</span> {p.right}
            </li>
          ))}
        </ul>
      ) : null}
      {q.expectedAnswer ? (
        <div className="rounded-[10px] border border-dashed border-success/40 bg-success-soft/50 px-3 py-2.5 text-[13px]" dir="auto">
          <span className="text-ink-muted">{t.expected}:</span> <b className="text-success">{q.expectedAnswer}</b>
          {q.rubric ? <p className="mt-1 text-xs text-ink-muted">{t.rubric}: {q.rubric}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

/** What the backend's questionInput takes, rebuilt from a stored question (to copy it or change its marks). */
function bodyOf(q: TeacherQuestion, marks = q.marks): QuestionBody {
  const base = { prompt: q.prompt, marks, topic: q.topic, lessonId: q.lessonId };
  if (q.type === 'multiple_choice') return { type: q.type, ...base, options: (q.options ?? []).map((o) => o.text), correctIndex: Math.max(0, (q.options ?? []).findIndex((o) => o.id === q.correctOptionId)) };
  if (q.type === 'matching') return { type: q.type, ...base, pairs: q.pairs ?? [] };
  return { type: q.type, ...base, expectedAnswer: q.expectedAnswer ?? '', rubric: q.rubric ?? '' };
}

/** Every question gets the same share of the exam's grade (the first ones take the remainder). */
export function evenMarks(total: number, n: number) {
  return Array.from({ length: n }, (_, i) => Math.max(1, Math.floor(total / n) + (i < total % n ? 1 : 0)));
}

const SEGMENTS = ['fill-brand', 'fill-violet', 'fill-amber', 'fill-success', 'fill-danger'];

/** "5 questions · 20 of 20 marks used", a bar split by each question's marks, and one press to spread them evenly. */
export function MarksSplit({ t, exam }: { t: T; exam: Exam }) {
  const { pending, error, act } = useAction(t);
  const qs = exam.questions;
  const target = evenMarks(exam.totalMarks, qs.length);
  const even = qs.every((q, i) => q.marks === target[i]);
  // ponytail: one PUT per changed question, lowered ones first so the total never passes the grade; a bulk route if exams grow big.
  const spread = () =>
    act(async () => {
      const changes = qs.map((q, i) => ({ q, m: target[i] ?? q.marks })).filter((c) => c.m !== c.q.marks).sort((a, b) => a.m - a.q.marks - (b.m - b.q.marks));
      for (const { q, m } of changes) await bff(`/exams/${exam.id}/questions/${q.id}`, examSchema, { method: 'PUT', body: bodyOf(q, m) });
    });
  const starts = qs.map((_, i) => qs.slice(0, i).reduce((sum, q) => sum + q.marks, 0));
  return (
    <div className="flex flex-none flex-col gap-1.5 rounded-2xl border border-line bg-white px-3.5 py-3 dark:bg-panel">
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <span className={exam.marksUsed === exam.totalMarks ? 'text-success' : 'text-ink-muted'}>{t.marksStatus.replace('{used}', String(exam.marksUsed)).replace('{total}', String(exam.totalMarks)).replace('{n}', String(qs.length))}</span>
        {exam.status === 'draft' && qs.length > 1 && !even && qs.length <= exam.totalMarks ? (
          <Button type="button" variant="ghost" size="sm" className="ms-auto h-7 text-brand" disabled={pending} onClick={spread}>
            <Scale aria-hidden="true" />
            {t.spreadMarks}
          </Button>
        ) : null}
      </div>
      <svg viewBox={`0 0 ${Math.max(1, exam.totalMarks)} 10`} preserveAspectRatio="none" className="h-2.5 w-full" role="img" aria-label={t.marksMeter}>
        <rect width={exam.totalMarks} height="10" rx="0.3" className="fill-line-soft" />
        {qs.map((q, i) => (
          <rect key={q.id} x={starts[i]} width={Math.max(0, q.marks - exam.totalMarks * 0.006)} height="10" className={SEGMENTS[i % SEGMENTS.length]} />
        ))}
      </svg>
      <Err text={error} />
    </div>
  );
}

/** The exam's questions: edit, copy, delete and reorder while it is a draft. */
export function ExamQuestions({ t, exam, lessons }: { t: T; exam: Exam; lessons: { id: string; title: string }[] }) {
  const { pending, error, act } = useAction(t);
  const [editing, setEditing] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  // Compact rows: one question open at a time (the first by default); the rest are one-line rows.
  const [openId, setOpenId] = useState<string | null>(null);
  const locked = exam.status === 'published';
  const left = exam.totalMarks - exam.marksUsed;
  const ids = exam.questions.map((q) => q.id);
  const move = (i: number, d: -1 | 1) => {
    const next = [...ids];
    [next[i], next[i + d]] = [next[i + d] ?? '', next[i] ?? ''];
    act(() => bff(`/exams/${exam.id}/order`, examSchema, { method: 'PUT', body: { ids: next } }));
  };
  const lessonTitle = (id: string | null) => (id ? lessons.find((l) => l.id === id)?.title : undefined);
  if (!exam.questions.length) return <p className="rounded-xl border border-dashed border-line bg-field p-6 text-center text-sm text-subtle">{t.noQuestions}</p>;
  const chosen = picked.filter((id) => ids.includes(id)); // questions deleted elsewhere drop out
  const all = chosen.length === ids.length;
  const pick = (id: string, on: boolean) => setPicked((p) => (on ? [...p, id] : p.filter((x) => x !== id)));
  // ponytail: one DELETE per question (an exam holds at most 100); a bulk route if that ever feels slow.
  const removePicked = () =>
    window.confirm(t.deleteSelectedConfirm.replace('{n}', String(chosen.length))) &&
    act(async () => {
      for (const id of chosen) await bff(`/exams/${exam.id}/questions/${id}`, examSchema, { method: 'DELETE' });
      setPicked([]);
    });
  /** Moves the ticked questions one place up or down together, keeping their order. */
  const movePicked = (d: -1 | 1) => {
    const next = [...ids];
    const order = d === -1 ? next.map((_, i) => i) : next.map((_, i) => next.length - 1 - i);
    for (const i of order) {
      const id = next[i];
      const j = i + d;
      if (!id || !chosen.includes(id) || j < 0 || j >= next.length || chosen.includes(next[j] ?? '')) continue;
      [next[i], next[j]] = [next[j] ?? '', id];
    }
    act(() => bff(`/exams/${exam.id}/order`, examSchema, { method: 'PUT', body: { ids: next } }));
  };
  const pickedMarks = exam.questions.filter((q) => chosen.includes(q.id)).reduce((n, q) => n + q.marks, 0);
  const duplicatePicked = () =>
    act(async () => {
      for (const q of exam.questions.filter((x) => chosen.includes(x.id))) await bff(`/exams/${exam.id}/questions`, examSchema, { method: 'POST', body: bodyOf(q) });
      setPicked([]);
    });
  const open = openId && ids.includes(openId) ? openId : ids[0];
  return (
    <div className="flex flex-col gap-2">
      {locked ? null : (
        <div className="flex min-h-8 flex-wrap items-center gap-3 px-1 text-[13px]">
          <Label className="font-normal leading-[inherit] text-[length:inherit] select-auto inline-flex items-center gap-2">
            <input type="checkbox" className="size-4 accent-brand" checked={all} ref={(el) => { if (el) el.indeterminate = chosen.length > 0 && !all; }} onChange={(e) => setPicked(e.target.checked ? ids : [])} disabled={pending} />
            {t.selectAll}
          </Label>
        </div>
      )}
      <Err text={error} />
      <ol className="flex flex-col gap-1.5">
        {exam.questions.map((q, i) =>
          q.id !== open && editing !== q.id ? (
            <li key={q.id} className={`flex items-center gap-2.5 rounded-xl border bg-white px-3 py-2 dark:bg-panel ${chosen.includes(q.id) ? 'border-brand' : 'border-[#EFE6D4] dark:border-line'}`}>
              {locked ? null : <input type="checkbox" className="size-[18px] flex-none accent-brand" checked={chosen.includes(q.id)} onChange={(e) => pick(q.id, e.target.checked)} disabled={pending} aria-label={t.selectQuestion.replace('{n}', String(i + 1))} />}
              <button type="button" onClick={() => setOpenId(q.id)} aria-label={`${t.openQuestion} ${i + 1}`} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md text-start focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
                <b className="w-6 flex-none text-[12.5px] tabular-nums">Q{i + 1}</b>
                <span className="min-w-0 flex-1 truncate text-[13px]" dir="auto">
                  {q.prompt}
                </span>
                <span className="inline-flex h-6 flex-none items-center rounded-lg bg-amber-soft px-2.5 text-[11.5px] font-semibold whitespace-nowrap text-[#7A4E06]">{t.marksN.replace('{n}', marks(q.marks))}</span>
                <ChevronDown className="size-4 flex-none text-ink-muted" aria-hidden="true" />
              </button>
            </li>
          ) : editing === q.id ? (
            <li key={q.id}>
              <QuestionForm
                t={t}
                type={q.type}
                initial={q}
                lessons={lessons}
                maxMarks={left + q.marks}
                busy={pending}
                onCancel={() => setEditing(null)}
                onSubmit={(body: QuestionBody) => act(() => bff(`/exams/${exam.id}/questions/${q.id}`, examSchema, { method: 'PUT', body }).then(() => setEditing(null)))}
              />
            </li>
          ) : (
            <li key={q.id} className={`flex gap-2.5 rounded-2xl border bg-white p-3.5 text-[14px] dark:bg-panel ${chosen.includes(q.id) ? 'border-brand' : 'border-line'}`}>
              {locked ? null : <input type="checkbox" className="mt-0.5 size-4 flex-none accent-brand" checked={chosen.includes(q.id)} onChange={(e) => pick(q.id, e.target.checked)} disabled={pending} aria-label={t.selectQuestion.replace('{n}', String(i + 1))} />}
              <QuestionCard
                t={t}
                q={q}
                lessonTitle={lessonTitle(q.lessonId)}
                actions={
                  locked ? null : (
                    <span className="flex flex-none items-center gap-0.5">
                      <Button type="button" variant="ghost" size="icon-sm" disabled={pending || i === 0} aria-label={t.moveUp} onClick={() => move(i, -1)}>
                        <ArrowUp aria-hidden="true" />
                      </Button>
                      <Button type="button" variant="ghost" size="icon-sm" disabled={pending || i === ids.length - 1} aria-label={t.moveDown} onClick={() => move(i, 1)}>
                        <ArrowDown aria-hidden="true" />
                      </Button>
                      <Button type="button" variant="ghost" size="icon-sm" disabled={pending} aria-label={t.edit} onClick={() => setEditing(q.id)}>
                        <Pencil aria-hidden="true" />
                      </Button>
                      <Button type="button" variant="ghost" size="icon-sm" disabled={pending || left < q.marks} aria-label={t.copyQuestion} title={left < q.marks ? t.errors.MARKS_EXCEED : undefined} onClick={() => act(() => bff(`/exams/${exam.id}/questions`, examSchema, { method: 'POST', body: bodyOf(q) }))}>
                        <Copy aria-hidden="true" />
                      </Button>
                      <Button type="button" variant="ghost" size="icon-sm" disabled={pending} aria-label={t.deleteQuestion} onClick={() => window.confirm(t.deleteQuestionConfirm) && act(() => bff(`/exams/${exam.id}/questions/${q.id}`, examSchema, { method: 'DELETE' }))}>
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </span>
                  )
                }
              />
            </li>
          ),
        )}
      </ol>
      {chosen.length && !locked ? (
        <div role="toolbar" aria-label={t.selectedN.replace('{n}', String(chosen.length))} className="sticky bottom-2 z-20 flex flex-wrap items-center gap-1.5 rounded-xl bg-[#141A26] px-3.5 py-2 text-[12.5px] text-white shadow-card">
          <b>{t.selectedN.replace('{n}', String(chosen.length))}</b>
          <span className="flex-1" />
          {(
            [
              { icon: ArrowUp, label: t.moveUp, run: () => movePicked(-1), off: chosen.includes(ids[0] ?? '') },
              { icon: ArrowDown, label: t.moveDown, run: () => movePicked(1), off: chosen.includes(ids.at(-1) ?? '') },
              { icon: Copy, label: t.duplicate, run: duplicatePicked, off: pickedMarks > left },
            ] as const
          ).map(({ icon: Icon, label, run, off }) => (
            <Button key={label} type="button" variant="ghost" size="sm" disabled={pending || off} onClick={run} title={label === t.duplicate && off ? t.errors.MARKS_EXCEED : undefined} className="h-8 text-white hover:bg-white/10 hover:text-white">
              <Icon aria-hidden="true" />
              {label}
            </Button>
          ))}
          <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={removePicked} className="h-8 text-[#FFB4A8] hover:bg-white/10 hover:text-[#FFB4A8]">
            <Trash2 aria-hidden="true" />
            {t.deleteSelected.replace('{n}', String(chosen.length))}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/** Delete, or take a published exam without attempts back to draft. */
export function ExamControls({ t, lang, exam, afterDelete }: { t: T; lang: string; exam: Exam; afterDelete?: string }) {
  const { pending, error, act, router } = useAction(t);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {exam.status === 'published' && !exam.attempts ? (
          <Button type="button" size="sm" variant="outline" className="rounded-full" disabled={pending} onClick={() => act(() => bff(`/exams/${exam.id}/unpublish`, examSchema, { method: 'POST' }))}>
            <Undo2 className="rtl:-scale-x-100" aria-hidden="true" />
            {t.unpublish}
          </Button>
        ) : null}
        <Button type="button" size="icon" variant="outline" className="rounded-[10px] text-destructive" disabled={pending} aria-label={t.delete} title={t.delete} onClick={() => window.confirm(t.deleteConfirm) && act(() => bff(`/exams/${exam.id}`, z.undefined(), { method: 'DELETE' }), () => router.push(afterDelete ?? `/${lang}/teacher/exams`))}>
          <Trash2 aria-hidden="true" />
        </Button>
        {exam.status === 'draft' ? (
          <Button type="button" className="rounded-[10px]" disabled={pending || exam.generating || !exam.questions.length} onClick={() => act(() => bff(`/exams/${exam.id}/publish`, examSchema, { method: 'POST' }))}>
            <Send className="rtl:-scale-x-100" aria-hidden="true" />
            {t.publish}
          </Button>
        ) : null}
      </div>
      <Err text={error} />
    </div>
  );
}

/** Publishes a draft straight from its card on the exams board. */
export function PublishExam({ t, id, disabled }: { t: T; id: string; disabled?: boolean }) {
  const { pending, error, act } = useAction(t);
  return (
    <div className="flex flex-col gap-1">
      <Button type="button" size="sm" className="self-start rounded-[10px]" disabled={pending || disabled} onClick={() => act(() => bff(`/exams/${id}/publish`, examSchema, { method: 'POST' }))}>
        <Send className="rtl:-scale-x-100" aria-hidden="true" />
        {t.publish}
      </Button>
      <Err text={error} />
    </div>
  );
}

/** Organizations copy a library exam into their own draft, then open it in the builder. */
export function CloneTemplate({ t, lang, id }: { t: T; lang: string; id: string }) {
  const { pending, error, act, router } = useAction(t);
  return (
    <div className="flex flex-col items-start gap-1">
      <Button type="button" size="sm" variant="outline" className="rounded-full" disabled={pending} onClick={() => act(() => bff(`/exams/${id}/duplicate`, examSchema, { method: 'POST' }), (e) => router.push(`/${lang}/teacher/exams/exam/${(e as Exam).id}`))}>
        <Copy aria-hidden="true" />
        {t.clone}
      </Button>
      <Err text={error} />
    </div>
  );
}

/** Starts (or resumes) an attempt and opens it. */
export function StartAttempt({ t, lang, id, label }: { t: T; lang: string; id: string; label: string }) {
  const { pending, error, act, router } = useAction(t);
  return (
    <div className="flex flex-col items-end gap-1">
      <Button type="button" size="sm" className="rounded-full" disabled={pending} onClick={() => act(() => bff(`/exams/${id}/attempts`, attemptSchema, { method: 'POST' }), (a) => router.push(`/${lang}/student/exams/${(a as { id: string }).id}`))}>
        <Play className="rtl:-scale-x-100" aria-hidden="true" />
        {label}
      </Button>
      <Err text={error} />
    </div>
  );
}

/** The teacher's marks for one answer: replaces the AI's (or the automatic) marks, with a reason for the audit log. */
export function GradeAnswer({ t, attemptId, questionId, max, marks, feedback }: { t: T; attemptId: string; questionId: string; max: number; marks: number | null; feedback: string }) {
  const { pending, error, act } = useAction(t);
  const [value, setValue] = useState(marks === null ? '' : String(marks));
  const [note, setNote] = useState(feedback);
  const [reason, setReason] = useState('');
  const n = Number(value);
  const ok = value !== '' && n >= 0 && n <= max;
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) act(() => bff(`/exam-attempts/${attemptId}/grades/${questionId}`, reviewSchema, { method: 'PUT', body: { marks: n, feedback: note.trim() || undefined, reason: reason.trim() } }));
      }}
    >
      <Label className="items-stretch font-normal leading-[inherit] text-[length:inherit] select-auto flex flex-col gap-1">
        <span className="text-xs text-ink-muted">{t.marksOutOf.replace('{max}', String(max))}</span>
        <Input type="number" min={0} max={max} step={0.5} value={value} onChange={(e) => setValue(e.target.value)} required className="h-9 w-24 rounded-xl" />
      </Label>
      <Label className="items-stretch font-normal leading-[inherit] text-[length:inherit] select-auto flex min-w-40 flex-1 flex-col gap-1">
        <span className="text-xs text-ink-muted">{t.feedback}</span>
        <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} dir="auto" className="h-9 rounded-xl" />
      </Label>
      <Label className="items-stretch font-normal leading-[inherit] text-[length:inherit] select-auto flex min-w-32 flex-1 flex-col gap-1">
        <span className="text-xs text-ink-muted">{t.reason}</span>
        <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} dir="auto" placeholder={t.reasonPh} className="h-9 rounded-xl" />
      </Label>
      <Button type="submit" size="sm" disabled={pending || !ok} className="h-9 rounded-full">
        <Save aria-hidden="true" />
        {t.saveMarks}
      </Button>
      <Err text={error} />
    </form>
  );
}

/** Confirms every mark on the attempt: the result stops being provisional for the learner. */
export function ConfirmReview({ t, attemptId }: { t: T; attemptId: string }) {
  const { pending, error, act } = useAction(t);
  return (
    <div className="flex flex-col gap-1">
      <Button type="button" size="sm" className="self-start rounded-full" disabled={pending} onClick={() => act(() => bff(`/exam-attempts/${attemptId}/confirm`, reviewSchema, { method: 'POST' }))}>
        <Check aria-hidden="true" />
        {t.confirm}
      </Button>
      <Err text={error} />
    </div>
  );
}
