'use client';

import { Check, Clock, Send, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { bff, ClientApiError } from '@/features/courses/client-api';
import type { Dictionary } from '@/i18n/get-dictionary';
import { attemptSchema, marks, type Attempt, type LearnerQuestion } from './schemas';
import { Label } from '@/components/ui/label';
import { MicButton } from '@/features/courses/Dictation';

type T = Dictionary['exams'];
type Answer = string | number[] | null;
type Q = LearnerQuestion & Partial<Pick<Attempt['questions'][number], 'answer' | 'awarded' | 'feedback' | 'correctOptionId' | 'correctRights' | 'expectedAnswer'>>;

const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * The exam as the learner answers it. `attempt` in progress: answers save as they change and the paper submits when
 * time runs out. Without `attempt` it is the teacher's preview (nothing is saved). After submitting it shows the result;
 * keys appear only when the backend sends them.
 */
export function ExamPaper({ t, questions, attempt }: { t: T; questions: Q[]; attempt?: Attempt }) {
  const router = useRouter();
  const taking = attempt?.status === 'in_progress';
  const done = attempt && !taking;
  const [answers, setAnswers] = useState<Record<string, Answer>>(() => Object.fromEntries(questions.map((q) => [q.id, q.answer ?? null])));
  const [saving, setSaving] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const endsAt = attempt?.endsAt?.getTime() ?? null;

  const save = (qid: string, answer: Answer) => {
    if (!taking || !attempt) return;
    setSaving((n) => n + 1);
    bff(`/exam-attempts/${attempt.id}/answers/${qid}`, attemptSchema, { method: 'PUT', body: { answer } })
      .then(() => setError(null))
      .catch((e: unknown) => {
        if (e instanceof ClientApiError && (e.code === 'TIME_UP' || e.code === 'ATTEMPT_SUBMITTED')) router.refresh();
        else setError(t.saveFailed);
      })
      .finally(() => setSaving((n) => n - 1));
  };
  const set = (qid: string, answer: Answer, delay = 0) => {
    setAnswers((a) => ({ ...a, [qid]: answer }));
    clearTimeout(timers.current[qid]);
    if (delay) timers.current[qid] = setTimeout(() => save(qid, answer), delay);
    else save(qid, answer);
  };
  // Dictation appends each phrase to the latest text (the recogniser keeps its first callback, so read state here).
  // ponytail: the save is scheduled inside the updater; it is debounced, so a repeated call only resets the timer.
  const dictate = (qid: string, text: string) =>
    setAnswers((a) => {
      const cur = typeof a[qid] === 'string' ? a[qid] : '';
      const next = (cur ? `${cur} ${text}` : text).slice(0, 8000);
      clearTimeout(timers.current[qid]);
      timers.current[qid] = setTimeout(() => save(qid, next), 800);
      return { ...a, [qid]: next };
    });

  async function submit(auto = false) {
    if (!attempt || submitting) return;
    if (!auto && !window.confirm(t.submitConfirm)) return;
    setSubmitting(true);
    // Typed answers still waiting for their debounce are sent first.
    for (const [qid, h] of Object.entries(timers.current)) {
      clearTimeout(h);
      await bff(`/exam-attempts/${attempt.id}/answers/${qid}`, attemptSchema, { method: 'PUT', body: { answer: answers[qid] ?? null } }).catch(() => undefined);
    }
    timers.current = {};
    await bff(`/exam-attempts/${attempt.id}/submit`, attemptSchema, { method: 'POST' }).catch(() => undefined);
    router.refresh();
  }

  // The countdown; at zero the paper hands itself in.
  const timeUp = useEffectEvent(() => void submit(true));
  useEffect(() => {
    if (!taking || !endsAt) return;
    const h = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= endsAt) {
        clearInterval(h);
        timeUp();
      }
    }, 1000);
    return () => clearInterval(h);
  }, [taking, endsAt]);
  const left = endsAt ? endsAt - now : null;
  // While free text is being marked, check back for the result.
  useEffect(() => {
    if (attempt?.status !== 'grading') return;
    const h = setInterval(() => router.refresh(), 3000);
    return () => clearInterval(h);
  }, [attempt?.status, router]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      {taking ? (
        <div className="flex flex-none flex-wrap items-center gap-3 rounded-xl border border-line bg-white px-3 py-2 text-sm dark:bg-panel">
          {left !== null ? (
            <span className={`inline-flex items-center gap-1.5 font-medium tabular-nums ${left < 60_000 ? 'text-destructive' : ''}`} role="timer" aria-label={t.timeLeft}>
              <Clock className="size-4" aria-hidden="true" />
              {clock(left)}
            </span>
          ) : null}
          <span className="text-subtle">{saving ? t.saving : t.saved}</span>
          {error ? (
            <span role="alert" className="text-destructive">
              {error}
            </span>
          ) : null}
          <Button type="button" size="sm" className="ms-auto rounded-full" disabled={submitting} onClick={() => void submit()}>
            <Send className="rtl:-scale-x-100" aria-hidden="true" />
            {t.submit}
          </Button>
        </div>
      ) : null}
      {done ? (
        <div className="flex flex-none flex-col gap-0.5 rounded-xl border border-line bg-white px-3 py-2 dark:bg-panel">
          {attempt.status === 'grading' ? (
            <p className="text-sm">{t.grading}</p>
          ) : (
            <p className="text-lg font-semibold tabular-nums">{t.scoreOf.replace('{score}', marks(attempt.score)).replace('{total}', String(attempt.exam.totalMarks))}</p>
          )}
          {attempt.provisional ? <p className="text-sm text-subtle">{t.provisionalNote}</p> : null}
        </div>
      ) : null}
      <ol className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pb-4">
        {questions.map((q) => {
          const a = answers[q.id] ?? null;
          const read = Boolean(done);
          return (
            <li key={q.id} className="flex flex-col gap-2 rounded-xl border border-line bg-white px-3 py-2.5 text-[14px] dark:bg-panel">
              <div className="flex items-baseline gap-2 text-xs text-subtle">
                <span>
                  {q.position + 1}. {t.types[q.type]}
                </span>
                <span className="ms-auto tabular-nums">{done && q.awarded !== undefined ? t.awarded.replace('{n}', marks(q.awarded)).replace('{max}', String(q.marks)) : t.marksN.replace('{n}', String(q.marks))}</span>
              </div>
              <p className="whitespace-pre-wrap" dir="auto">
                {q.prompt}
              </p>
              {q.type === 'multiple_choice' && q.options ? (
                <fieldset className="flex flex-col gap-1" disabled={read}>
                  <legend className="sr-only">{q.prompt}</legend>
                  {q.options.map((o) => {
                    const right = q.correctOptionId === o.id;
                    return (
                      <Label key={o.id} className={`font-normal leading-[inherit] text-[length:inherit] select-auto flex items-center gap-2 rounded-lg px-2 py-1 ${a === o.id ? 'bg-brand-soft' : ''} ${right ? 'font-medium text-success' : ''}`}>
                        <input type="radio" name={`q-${q.id}`} className="size-4 accent-brand" checked={a === o.id} onChange={() => set(q.id, o.id)} />
                        <span dir="auto">{o.text}</span>
                        {right ? <Check className="size-3.5" aria-label={t.correct} /> : null}
                      </Label>
                    );
                  })}
                </fieldset>
              ) : null}
              {q.type === 'matching' && q.lefts && q.rights ? (
                <div className="flex flex-col gap-1.5">
                  {q.lefts.map((l, i) => {
                    const arr = Array.isArray(a) ? a : (q.lefts ?? []).map(() => -1);
                    const pick = arr[i] ?? -1;
                    const key = q.correctRights?.[i];
                    return (
                      <Label key={i} className="font-normal leading-[inherit] text-[length:inherit] select-auto flex flex-wrap items-center gap-2">
                        <span className="min-w-24 flex-1" dir="auto">
                          {l}
                        </span>
                        <NativeSelect value={String(pick)} disabled={read} onChange={(e) => set(q.id, arr.map((v, j) => (j === i ? Number(e.target.value) : v)))} className="h-9 min-w-40 rounded-xl">
                          <NativeSelectOption value="-1">{t.choose}</NativeSelectOption>
                          {q.rights?.map((r, k) => (
                            <NativeSelectOption key={k} value={String(k)}>
                              {r}
                            </NativeSelectOption>
                          ))}
                        </NativeSelect>
                        {key !== undefined && key !== pick ? (
                          <span className="text-xs text-success" dir="auto">
                            {t.correct}: {q.rights?.[key]}
                          </span>
                        ) : null}
                      </Label>
                    );
                  })}
                </div>
              ) : null}
              {q.type === 'free_text' ? (
                <div className="relative">
                  <Textarea
                    value={typeof a === 'string' ? a : ''}
                    readOnly={read}
                    rows={3}
                    maxLength={8000}
                    dir="auto"
                    aria-label={q.prompt}
                    onChange={(e) => set(q.id, e.target.value, 800)}
                    className="rounded-xl pe-12"
                  />
                  {read ? null : <MicButton labels={t.mic} onText={(x) => dictate(q.id, x)} className="absolute end-2 bottom-2 size-[30px] rounded-full bg-[#F3F5F9] text-ink-muted dark:bg-surface" />}
                </div>
              ) : null}
              {done && q.expectedAnswer ? (
                <p className="text-sm text-success" dir="auto">
                  {t.expected}: {q.expectedAnswer}
                </p>
              ) : null}
              {done && q.feedback ? (
                <p className="inline-flex items-start gap-1 text-sm text-ink-muted" dir="auto">
                  {q.awarded === q.marks ? <Check className="mt-0.5 size-3.5 flex-none text-success" aria-hidden="true" /> : <X className="mt-0.5 size-3.5 flex-none" aria-hidden="true" />}
                  {q.feedback}
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
