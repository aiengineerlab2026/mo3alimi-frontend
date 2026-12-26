import { ArrowLeft, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ConfirmReview, GradeAnswer, QuestionCard } from '@/features/exams/ExamActions';
import { marks, type Review } from '@/features/exams/schemas';
import { getReview } from '@/features/exams/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

type A = Review['answers'][number];

/** The learner's answer in words: the chosen option, the matched pairs, or the text. */
function shown(a: A, none: string) {
  const q = a.question;
  if (a.answer === null) return none;
  if (typeof a.answer === 'string') return q.type === 'multiple_choice' ? (q.options?.find((o) => o.id === a.answer)?.text ?? none) : a.answer;
  return (q.pairs ?? []).map((p, i) => `${p.left} → ${q.rights?.[(a.answer as number[])[i] ?? -1] ?? '–'}`).join('\n');
}

/** One attempt for the teacher: each answer with its automatic or AI marks, overrides with a reason, then confirm. */
export default async function AttemptReview({ params }: PageProps<'/[lang]/teacher/exams/attempts/[attemptId]'>) {
  const { lang, attemptId } = await params;
  if (!isLocale(lang)) notFound();
  const [{ exams: t }, r] = await Promise.all([getDictionary(lang), getReview(attemptId)]);
  const a = r.attempt;
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-6 lg:p-8">
      <Link href={`/${lang}/teacher/exams`} className="inline-flex flex-none items-center gap-1.5 text-sm text-subtle hover:underline">
        <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden="true" />
        {t.back}
      </Link>
      <header className="flex flex-none flex-wrap items-center gap-3">
        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className="text-2xl font-semibold tracking-tight" dir="auto">
            {a.student.displayName}
          </h1>
          <p className="text-sm text-subtle">
            {t.attemptN.replace('{n}', String(a.number))} · {a.status === 'graded' ? t.scoreOf.replace('{score}', marks(a.score)).replace('{total}', String(a.maxScore)) : t.attemptStatus[a.status]}
            {a.needsReview ? ` · ${t.needsReview}` : ` · ${t.reviewed}`}
          </p>
        </div>
        {a.needsReview && a.status === 'graded' ? <ConfirmReview t={t} attemptId={a.id} /> : null}
      </header>
      <ol className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pb-4">
        {r.answers.map((x) => (
          <li key={x.question.id} className="flex flex-col gap-2 rounded-xl border border-line bg-white px-3 py-2.5 text-[14px] dark:bg-panel">
            <QuestionCard t={t} q={x.question} />
            <div className="rounded-lg bg-field px-3 py-2">
              <p className="text-xs text-subtle">{t.learnerAnswer}</p>
              <p className="whitespace-pre-wrap" dir="auto">
                {shown(x, t.noAnswer)}
              </p>
            </div>
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium tabular-nums">{t.awarded.replace('{n}', marks(x.marks)).replace('{max}', String(x.question.marks))}</span>
              {x.gradedBy ? <span className="text-subtle">{t.gradedBy[x.gradedBy]}</span> : <span className="text-destructive">{t.ungraded}</span>}
              {x.gradedBy === 'teacher' && x.aiMarks !== null ? (
                <span className="inline-flex items-center gap-1 text-xs text-violet">
                  <Sparkles className="size-3" aria-hidden="true" />
                  {t.aiSuggested.replace('{n}', marks(x.aiMarks))}
                </span>
              ) : null}
            </p>
            {x.feedback ? (
              <p className="text-sm text-ink-muted" dir="auto">
                {x.feedback}
              </p>
            ) : null}
            {a.status === 'graded' ? <GradeAnswer t={t} attemptId={a.id} questionId={x.question.id} max={x.question.marks} marks={x.marks} feedback={x.feedback} /> : null}
          </li>
        ))}
      </ol>
    </div>
  );
}
