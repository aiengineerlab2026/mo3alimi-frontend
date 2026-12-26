'use client';

import { ArrowDown, ArrowUp, Check, Copy, Pencil, Play, Save, Sparkles, Trash2, Undo2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { bff, ClientApiError } from '@/features/courses/client-api';
import type { Dictionary } from '@/i18n/get-dictionary';
import { QuestionForm, type QuestionBody } from './QuestionForm';
import { attemptSchema, examSchema, reviewSchema, type Exam, type TeacherQuestion } from './schemas';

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

/** A question with its key, as the teacher sees it. */
export function QuestionCard({ t, q, lessonTitle }: { t: T; q: TeacherQuestion; lessonTitle?: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="flex flex-wrap items-center gap-x-2 text-xs text-subtle">
        <span>
          {q.position + 1}. {t.types[q.type]} · {t.marksN.replace('{n}', String(q.marks))}
        </span>
        {q.topic ? <span dir="auto">#{q.topic}</span> : null}
        {lessonTitle ? <span dir="auto">{lessonTitle}</span> : null}
        {q.source === 'ai' ? (
          <span className="inline-flex items-center gap-0.5 text-violet">
            <Sparkles className="size-3" aria-hidden="true" />
            {t.aiWritten}
          </span>
        ) : null}
      </span>
      <p className="whitespace-pre-wrap" dir="auto">
        {q.prompt}
      </p>
      {q.options ? (
        <ul className="flex flex-col gap-0.5 ps-3 text-sm">
          {q.options.map((o) => (
            <li key={o.id} className={o.id === q.correctOptionId ? 'font-medium text-success' : 'text-ink-muted'} dir="auto">
              {o.id === q.correctOptionId ? <Check className="me-1 inline size-3.5" aria-label={t.correct} /> : null}
              {o.text}
            </li>
          ))}
        </ul>
      ) : null}
      {q.pairs ? (
        <ul className="flex flex-col gap-0.5 ps-3 text-sm text-ink-muted">
          {q.pairs.map((p, i) => (
            <li key={i} dir="auto">
              {p.left} ↔ {p.right}
            </li>
          ))}
        </ul>
      ) : null}
      {q.expectedAnswer ? (
        <p className="text-sm text-ink-muted" dir="auto">
          {t.expected}: {q.expectedAnswer}
          {q.rubric ? ` · ${t.rubric}: ${q.rubric}` : ''}
        </p>
      ) : null}
    </div>
  );
}

/** The exam's questions: edit, delete and reorder while it is a draft. */
export function ExamQuestions({ t, exam, lessons }: { t: T; exam: Exam; lessons: { id: string; title: string }[] }) {
  const { pending, error, act } = useAction(t);
  const [editing, setEditing] = useState<string | null>(null);
  const locked = exam.status === 'published';
  const ids = exam.questions.map((q) => q.id);
  const move = (i: number, d: -1 | 1) => {
    const next = [...ids];
    [next[i], next[i + d]] = [next[i + d] ?? '', next[i] ?? ''];
    act(() => bff(`/exams/${exam.id}/order`, examSchema, { method: 'PUT', body: { ids: next } }));
  };
  const lessonTitle = (id: string | null) => (id ? lessons.find((l) => l.id === id)?.title : undefined);
  if (!exam.questions.length) return <p className="rounded-xl border border-dashed border-line bg-field p-6 text-center text-sm text-subtle">{t.noQuestions}</p>;
  return (
    <div className="flex flex-col gap-2">
      <Err text={error} />
      <ol className="flex flex-col gap-2.5">
        {exam.questions.map((q, i) =>
          editing === q.id ? (
            <li key={q.id}>
              <QuestionForm
                t={t}
                type={q.type}
                initial={q}
                lessons={lessons}
                busy={pending}
                onCancel={() => setEditing(null)}
                onSubmit={(body: QuestionBody) => act(() => bff(`/exams/${exam.id}/questions/${q.id}`, examSchema, { method: 'PUT', body }).then(() => setEditing(null)))}
              />
            </li>
          ) : (
            <li key={q.id} className="flex gap-2 rounded-xl border border-line bg-white px-3 py-2 text-[14px] dark:bg-panel">
              <QuestionCard t={t} q={q} lessonTitle={lessonTitle(q.lessonId)} />
              {locked ? null : (
                <div className="flex flex-none flex-col gap-0.5">
                  <Button type="button" variant="ghost" size="icon-sm" disabled={pending || i === 0} aria-label={t.moveUp} onClick={() => move(i, -1)}>
                    <ArrowUp aria-hidden="true" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon-sm" disabled={pending || i === ids.length - 1} aria-label={t.moveDown} onClick={() => move(i, 1)}>
                    <ArrowDown aria-hidden="true" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon-sm" disabled={pending} aria-label={t.edit} onClick={() => setEditing(q.id)}>
                    <Pencil aria-hidden="true" />
                  </Button>
                  <Button type="button" variant="ghost" size="icon-sm" disabled={pending} aria-label={t.deleteQuestion} onClick={() => window.confirm(t.deleteQuestionConfirm) && act(() => bff(`/exams/${exam.id}/questions/${q.id}`, examSchema, { method: 'DELETE' }))}>
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              )}
            </li>
          ),
        )}
      </ol>
    </div>
  );
}

/** Delete, or take a published exam without attempts back to draft. */
export function ExamControls({ t, lang, exam }: { t: T; lang: string; exam: Exam }) {
  const { pending, error, act, router } = useAction(t);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap gap-2">
        {exam.status === 'published' && !exam.attempts ? (
          <Button type="button" size="sm" variant="outline" className="rounded-full" disabled={pending} onClick={() => act(() => bff(`/exams/${exam.id}/unpublish`, examSchema, { method: 'POST' }))}>
            <Undo2 className="rtl:-scale-x-100" aria-hidden="true" />
            {t.unpublish}
          </Button>
        ) : null}
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="rounded-full text-destructive"
          disabled={pending}
          onClick={() => window.confirm(t.deleteConfirm) && act(() => bff(`/exams/${exam.id}`, z.undefined(), { method: 'DELETE' }), () => router.push(`/${lang}/teacher/exams`))}
        >
          <Trash2 aria-hidden="true" />
          {t.delete}
        </Button>
      </div>
      <Err text={error} />
    </div>
  );
}

/** Organizations copy a library exam into their own draft, then open it in the builder. */
export function CloneTemplate({ t, lang, id }: { t: T; lang: string; id: string }) {
  const { pending, error, act, router } = useAction(t);
  return (
    <div className="flex flex-col items-end gap-1">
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
      <label className="flex flex-col gap-1">
        <span className="text-xs text-ink-muted">{t.marksOutOf.replace('{max}', String(max))}</span>
        <Input type="number" min={0} max={max} step={0.5} value={value} onChange={(e) => setValue(e.target.value)} required className="h-9 w-24 rounded-xl" />
      </label>
      <label className="flex min-w-40 flex-1 flex-col gap-1">
        <span className="text-xs text-ink-muted">{t.feedback}</span>
        <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} dir="auto" className="h-9 rounded-xl" />
      </label>
      <label className="flex min-w-32 flex-1 flex-col gap-1">
        <span className="text-xs text-ink-muted">{t.reason}</span>
        <Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} dir="auto" placeholder={t.reasonPh} className="h-9 rounded-xl" />
      </label>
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
