import { Plus } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { EmptyState, Page, PageHeader } from '@/components/page-layout';
import { buttonVariants } from '@/components/ui/button';
import { listExercises } from '@/features/exercises/server';
import { percent } from '@/features/exercises/schemas';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

/** The teacher's exercises with each one's progress across learners. */
export default async function ExercisesPage({ params }: PageProps<'/[lang]/teacher/exams'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [{ exercises: t }, list] = await Promise.all([getDictionary(lang), listExercises()]);
  const date = new Intl.DateTimeFormat(lang, { dateStyle: 'medium' });
  return (
    <Page>
      <PageHeader title={t.title}>{t.intro}</PageHeader>
      <Link href={`/${lang}/teacher/exams/new`} className={buttonVariants({ className: 'mb-5 rounded-xl' })}>
        <Plus aria-hidden="true" />
        {t.create}
      </Link>
      {list.items.length ? (
        <ul className="flex flex-col divide-y divide-line-soft rounded-2xl border border-line bg-white shadow-card dark:bg-panel">
          {list.items.map((e) => {
            const avg = percent(e.avgScore);
            return (
              <li key={e.id}>
                <Link href={`/${lang}/teacher/exams/${e.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-field focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-medium" dir="auto">
                      {e.title || t.status.generating}
                    </span>
                    <span className="truncate text-sm text-subtle" dir="auto">
                      {e.courseTitle} · {date.format(e.createdAt)}
                    </span>
                  </div>
                  <span className="text-sm text-ink-muted tabular-nums">
                    {e.status === 'assigned'
                      ? [t.learnersCount.replace('{n}', String(e.learners)), t.completedCount.replace('{n}', String(e.completed)), avg === null ? null : t.avg.replace('{p}', String(avg))].filter(Boolean).join(' · ')
                      : t.status[e.status]}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState title={t.empty} body={t.emptyBody} />
      )}
    </Page>
  );
}
