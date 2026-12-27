import { ArrowLeft, BookOpen, CalendarClock, ClipboardCheck, Library, RotateCcw, Timer, Users } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ExamControls, ExamQuestions, MarksSplit } from '@/features/exams/ExamActions';
import { marks } from '@/features/exams/schemas';
import { getExam, getExamOptions, getResults } from '@/features/exams/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

/**
 * One exam beside its builder chat: settings at a glance and the questions (editable while a draft). Once published,
 * results judged on each learner's first attempt, weak lessons and topics, and attempts to review.
 */
export default async function ExamPage({ params }: PageProps<'/[lang]/teacher/exams/exam/[examId]'>) {
  const { lang, examId } = await params;
  if (!isLocale(lang)) notFound();
  const [{ exams: t }, exam, options] = await Promise.all([getDictionary(lang), getExam(examId), getExamOptions()]);
  const results = exam.status === 'published' && !exam.template ? await getResults(examId) : null;
  const lessons = options.courses.find((c) => c.id === exam.course?.id)?.lessons ?? [];
  const date = new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' });
  const facts = [
    { icon: BookOpen, text: exam.course ? `${exam.course.title}${exam.lesson ? ` · ${exam.lesson.title}` : ''}` : t.noCourse },
    { icon: CalendarClock, text: exam.dueAt ? t.dueOn.replace('{d}', date.format(exam.dueAt)) : t.noDue },
    { icon: Timer, text: exam.timeLimitMinutes ? t.minutesN.replace('{n}', String(exam.timeLimitMinutes)) : t.noLimit },
    { icon: RotateCcw, text: t.attemptsN.replace('{n}', String(exam.maxAttempts)) },
    exam.template ? { icon: Library, text: t.libraryExam } : exam.course ? { icon: Users, text: exam.recipients.length ? t.learnersN.replace('{n}', String(exam.recipients.length)) : t.everyone } : null,
  ].filter((f) => f !== null);
  const card = 'flex min-h-0 flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-card dark:bg-panel';
  const weak = (label: string, items: { key: string; label: string; accuracy: number }[]) =>
    items.length ? (
      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-medium">{label}</h3>
        <ul className="flex flex-wrap gap-1.5">
          {items.slice(0, 6).map((w) => (
            <li key={w.key} className={`rounded-full px-2.5 py-0.5 text-xs ${w.accuracy < 50 ? 'bg-destructive/10 text-destructive' : 'bg-field text-ink-muted'}`} dir="auto">
              {w.label} · {w.accuracy}%
            </li>
          ))}
        </ul>
      </div>
    ) : null;

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 p-6 lg:p-8">
      <header className="flex flex-none flex-col gap-2.5">
        <Link href={`/${lang}/teacher/exams`} className="inline-flex items-center gap-1.5 text-sm text-subtle hover:underline">
          <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden="true" />
          {t.back}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[26px] font-bold tracking-tight break-words" dir="auto">
            {exam.title}
          </h1>
          <span className={`rounded-md px-2 py-0.5 text-[11.5px] font-medium ${exam.status === 'published' ? 'bg-success-soft text-success' : 'bg-field text-ink-muted'}`}>{t.status[exam.status]}</span>
          <div className="ms-auto">
            <ExamControls t={t} lang={lang} exam={exam} />
          </div>
        </div>
        <ul className="flex flex-wrap gap-1.5">
          {facts.map(({ icon: Icon, text }) => (
            <li key={text} className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 text-[12.5px] dark:bg-panel" dir="auto">
              <Icon className="size-3.5 text-subtle" aria-hidden="true" />
              {text}
            </li>
          ))}
        </ul>
        <MarksSplit t={t} exam={exam} />
        {exam.generating ? <p className="text-sm text-violet">{t.generating}</p> : null}
      </header>

      <div className={`grid min-h-0 flex-1 gap-4 ${results ? 'lg:grid-cols-2' : ''}`}>
        <section className="flex min-h-0 flex-col" aria-labelledby="exam-questions">
          <h2 id="exam-questions" className="sr-only">
            {t.questions}
          </h2>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <ExamQuestions t={t} exam={exam} lessons={lessons} />
          </div>
        </section>
        {results ? (
          <section className={card} aria-labelledby="exam-results">
            <h2 id="exam-results" className="flex-none font-semibold">
              {t.results}
            </h2>
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
              {results.students.length ? (
                <>
                  {weak(t.weakTopics, results.weakTopics)}
                  {weak(t.weakLessons, results.weakLessons)}
                  <div className="flex flex-col gap-1">
                    <h3 className="text-sm font-medium">{t.byQuestion}</h3>
                    <ul className="flex flex-col gap-1 text-sm">
                      {results.questions.map((q) => (
                        <li key={q.id} className="flex items-center gap-2">
                          <span className="w-6 flex-none text-subtle tabular-nums">{q.position + 1}.</span>
                          <span className="min-w-0 flex-1 truncate" dir="auto">
                            {q.prompt}
                          </span>
                          <meter className="h-2 w-20 flex-none" min={0} max={100} low={50} optimum={100} value={q.firstAttemptAccuracy ?? 0} aria-label={t.firstTry} />
                          <span className="w-10 flex-none text-end tabular-nums">{q.firstAttemptAccuracy === null ? '–' : `${q.firstAttemptAccuracy}%`}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="text-xs text-subtle">{t.firstTryNote}</p>
                  </div>
                  <div className="flex flex-col gap-1">
                    <h3 className="text-sm font-medium">{t.learners}</h3>
                    <ul className="flex flex-col divide-y divide-line-soft text-sm">
                      {results.students.map((s) => (
                        <li key={s.studentId} className="flex flex-wrap items-center gap-2 py-2">
                          <span className="min-w-0 flex-1 truncate font-medium" dir="auto">
                            {s.displayName}
                          </span>
                          <span className="text-ink-muted tabular-nums">
                            {t.firstAndBest.replace('{first}', marks(s.firstAttempt)).replace('{best}', marks(s.best)).replace('{total}', String(exam.totalMarks))}
                          </span>
                          <span className="flex basis-full flex-wrap gap-1.5">
                            {s.attempts.map((a) => (
                              <Link key={a.id} href={`/${lang}/teacher/exams/attempts/${a.id}`} className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs hover:bg-field ${a.needsReview ? 'border-amber text-[#7A4E06]' : 'border-line'}`}>
                                <ClipboardCheck className="size-3" aria-hidden="true" />
                                {t.attemptN.replace('{n}', String(a.number))} · {a.status === 'graded' ? marks(a.score) : t.attemptStatus[a.status]}
                                {a.needsReview ? ` · ${t.needsReview}` : ''}
                              </Link>
                            ))}
                            {s.weakest.length ? (
                              <span className="text-xs text-subtle" dir="auto">
                                {t.weakest}: {s.weakest.slice(0, 3).map((w) => w.label).join('، ')}
                              </span>
                            ) : null}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </>
              ) : (
                <p className="text-sm text-subtle">{t.noAttempts}</p>
              )}
            </div>
          </section>
        ) : null}
      </div>
    </div>
  );
}
