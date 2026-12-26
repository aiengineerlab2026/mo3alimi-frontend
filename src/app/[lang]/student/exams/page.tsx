import { Eye } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { EmptyState, Page, PageHeader } from '@/components/page-layout';
import { buttonVariants } from '@/components/ui/button';
import { StartAttempt } from '@/features/exams/ExamActions';
import { marks } from '@/features/exams/schemas';
import { getMyExams } from '@/features/exams/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

/** The learner's published exams: open ones to start or continue, finished ones with their best score. */
export default async function MyExams({ params }: PageProps<'/[lang]/student/exams'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [{ exams: t }, list] = await Promise.all([getDictionary(lang), getMyExams()]);
  const date = new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <Page>
      <PageHeader title={t.mineTitle}>{t.mineIntro}</PageHeader>
      {list.items.length ? (
        <ul className="flex flex-col divide-y divide-line-soft rounded-2xl border border-line bg-white shadow-card dark:bg-panel">
          {list.items.map((e) => {
            const canStart = e.open && (e.inProgressId || e.attemptsUsed < e.maxAttempts);
            return (
              <li key={e.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium" dir="auto">
                    {e.title}
                  </span>
                  <span className="text-sm text-subtle" dir="auto">
                    {[
                      e.courseTitle,
                      t.questionsN.replace('{n}', String(e.questions)),
                      e.timeLimitMinutes ? t.minutesN.replace('{n}', String(e.timeLimitMinutes)) : null,
                      e.dueAt ? t.dueOn.replace('{d}', date.format(e.dueAt)) : null,
                      t.attemptsUsed.replace('{n}', String(e.attemptsUsed)).replace('{max}', String(e.maxAttempts)),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  {e.best !== null ? (
                    <span className="text-sm font-medium tabular-nums">
                      {t.bestScore.replace('{score}', marks(e.best)).replace('{total}', String(e.totalMarks))}
                      {e.provisional ? ` · ${t.provisional}` : ''}
                    </span>
                  ) : null}
                </div>
                {e.latestId && !e.inProgressId ? (
                  <Link href={`/${lang}/student/exams/${e.latestId}`} className={buttonVariants({ variant: 'outline', size: 'sm', className: 'rounded-full' })}>
                    <Eye aria-hidden="true" />
                    {t.viewResult}
                  </Link>
                ) : null}
                {canStart ? <StartAttempt t={t} lang={lang} id={e.id} label={e.inProgressId ? t.continue : e.attemptsUsed ? t.retake : t.start} /> : !e.open ? <span className="text-sm text-subtle">{t.closed}</span> : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState title={t.mineEmpty} body={t.mineEmptyBody} />
      )}
    </Page>
  );
}
