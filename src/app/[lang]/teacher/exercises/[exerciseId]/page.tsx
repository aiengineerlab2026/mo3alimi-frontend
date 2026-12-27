import { ArrowLeft, CircleCheck, CircleAlert, Sparkles } from 'lucide-react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Page, PageHeader } from '@/components/page-layout';
import { MessageButton, ExerciseActions, MorePracticeButton } from '@/features/exercises/ExerciseActions';
import { QuestionList } from '@/features/exercises/ExerciseCreateChat';
import { percent } from '@/features/exercises/schemas';
import { getExercise } from '@/features/exercises/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

/** One exercise: each learner's progress and answers (AI grades flagged as provisional), then the questions with keys. */
export default async function ExercisePage({ params }: PageProps<'/[lang]/teacher/exercises/[exerciseId]'>) {
  const { lang, exerciseId } = await params;
  if (!isLocale(lang)) notFound();
  const [{ exercises: t, inbox }, e] = await Promise.all([getDictionary(lang), getExercise(exerciseId)]);
  const card = 'flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 shadow-card dark:bg-panel';
  const total = e.questions.length;
  return (
    <Page>
      <Link href={`/${lang}/teacher/exercises`} className="mb-3 inline-flex items-center gap-1.5 text-sm text-subtle hover:underline">
        <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden="true" />
        {t.back}
      </Link>
      <PageHeader title={e.title || t.status.generating}>
        <span dir="auto">{e.courseTitle}</span>
        {e.lesson ? (
          <>
            {' · '}
            <span dir="auto">{(e.kind === 'improvement' ? t.improvementFor : t.lessonLabel).replace('{lesson}', e.lesson.title)}</span>
          </>
        ) : null}
        {' · '}
        {t.status[e.status]}
        {e.ownerName ? ` · ${t.byOwner.replace('{name}', e.ownerName)}` : null}
      </PageHeader>
      <div className="flex flex-col gap-5">
        <section className={card}>
          <p className="whitespace-pre-wrap" dir="auto">
            {e.description}
          </p>
          {e.focus ? (
            <p className="text-sm text-ink-muted" dir="auto">
              {t.focus}: {e.focus}
            </p>
          ) : null}
          {/* Course staff and the owning organization see progress; only the author edits, sends or deletes. */}
          {e.mine ? <ExerciseActions t={t} lang={lang} id={e.id} canAssign={e.status === 'draft'} /> : null}
        </section>

        {e.assignments.length ? (
          <section className={card} aria-labelledby="ex-learners">
            <h2 id="ex-learners" className="font-semibold">
              {t.learners}
            </h2>
            <ul className="flex flex-col divide-y divide-line-soft">
              {e.assignments.map((a) => {
                const p = percent(a.score);
                const first = percent(a.firstScore);
                const before = percent(a.before?.firstTry ?? null);
                return (
                  <li key={a.id} className="flex items-start gap-2 py-2">
                    <details className="min-w-0 flex-1">
                      <summary className="flex cursor-pointer flex-wrap items-center gap-3 rounded-lg py-1 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
                        <span className="min-w-0 flex-1 truncate font-medium" dir="auto">
                          {a.displayName}
                        </span>
                        <span className="text-sm text-ink-muted tabular-nums">
                          {t.progressStatus[a.status]} · {t.answered.replace('{n}', String(a.answered)).replace('{total}', String(total))}
                          {p === null ? '' : ` · ${t.score.replace('{p}', String(p))}`}
                        </span>
                      </summary>
                      {e.kind === 'improvement' && a.status === 'completed' ? (
                        <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink-muted">
                          <span className="tabular-nums">
                            {t.beforeAfter
                              .replace('{before}', before === null ? '–' : `${before}%`)
                              .replace('{rating}', a.before?.rating ? (t.ratings[a.before.rating as keyof typeof t.ratings] ?? '') : '')
                              .replace('{first}', first === null ? '–' : `${first}%`)
                              .replace('{help}', p === null ? '–' : `${p}%`)}
                          </span>
                          {a.improved ? (
                            <span className="inline-flex items-center gap-1 text-success">
                              <CircleCheck className="size-4" aria-hidden="true" />
                              {t.improved}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-alert">
                              <CircleAlert className="size-4" aria-hidden="true" />
                              {t.notImproved}
                            </span>
                          )}
                          {a.improved === false && e.lesson ? <MorePracticeButton t={t} lang={lang} studentId={a.studentId} lessonId={e.lesson.id} /> : null}
                        </p>
                      ) : null}
                      <ol className="mt-2 flex flex-col gap-2 ps-2">
                        {e.questions.map((q) => {
                          const ans = a.answers.find((x) => x.position === q.position);
                          const chosen = q.options?.find((o) => o.id === ans?.answer)?.text;
                          return (
                            <li key={q.position} className="flex flex-col gap-0.5 rounded-xl bg-field px-3 py-2 text-sm">
                              <span className="font-medium" dir="auto">
                                {q.position + 1}. {q.prompt}
                              </span>
                              {!ans ? (
                                <span className="text-subtle">{t.notAnswered}</span>
                              ) : ans.skipped ? (
                                <span className="text-subtle">{t.skipped}</span>
                              ) : (
                                <>
                                  <span dir="auto">
                                    {t.yourAnswer}: {chosen ?? ans.answer}
                                  </span>
                                  <span className="flex items-center gap-1.5 text-ink-muted">
                                    <span className="tabular-nums">{t.score.replace('{p}', String(Math.round(ans.score * 100)))}</span>
                                    <span className="text-xs">{ans.firstCorrect ? t.rightFirstTry : t.attemptsN.replace('{n}', String(ans.attempts))}</span>
                                    {ans.aiJudged ? (
                                      <span className="inline-flex items-center gap-1 text-xs text-violet">
                                        <Sparkles className="size-3" aria-hidden="true" />
                                        {t.aiJudged}
                                      </span>
                                    ) : null}
                                  </span>
                                  {ans.aiJudged && ans.feedback ? (
                                    <span className="text-ink-muted" dir="auto">
                                      {ans.feedback}
                                    </span>
                                  ) : null}
                                </>
                              )}
                            </li>
                          );
                        })}
                      </ol>
                    </details>
                    <MessageButton t={inbox} lang={lang} userId={a.studentId} name={a.displayName} />
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        {e.objectives.length ? (
          <section className={card} aria-labelledby="ex-objectives">
            <h2 id="ex-objectives" className="font-semibold">
              {t.byObjective}
            </h2>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-start text-ink-muted">{t.objective}</TableHead>
                  <TableHead className="text-end text-ink-muted">{t.firstTryCol}</TableHead>
                  <TableHead className="text-end text-ink-muted">{t.withHelpCol}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {e.objectives.map((o) => (
                  <TableRow key={o.objective}>
                    <TableCell dir="auto">{o.objective || t.general}</TableCell>
                    <TableCell className="text-end tabular-nums">{o.firstTry === null ? '–' : `${percent(o.firstTry)}%`}</TableCell>
                    <TableCell className="text-end tabular-nums">{o.eventual === null ? '–' : `${percent(o.eventual)}%`}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </section>
        ) : null}

        {total ? (
          <section className={card} aria-labelledby="ex-questions">
            <h2 id="ex-questions" className="font-semibold">
              {t.questions}
            </h2>
            <QuestionList t={t} questions={e.questions} />
          </section>
        ) : null}
      </div>
    </Page>
  );
}
