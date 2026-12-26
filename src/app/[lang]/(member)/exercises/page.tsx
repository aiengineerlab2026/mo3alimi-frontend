import { Play, RotateCcw, Eye } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { EmptyState, Page, PageHeader } from '@/components/page-layout';
import { buttonVariants } from '@/components/ui/button';
import { percent } from '@/features/exercises/schemas';
import { getMyExercises } from '@/features/exercises/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

/** Exercises teachers sent to the caller, with where they stopped. */
export default async function MyExercises({ params }: PageProps<'/[lang]/exercises'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [{ exercises: t }, mine] = await Promise.all([getDictionary(lang), getMyExercises()]);
  return (
    <Page>
      <PageHeader title={t.mineTitle}>{t.mineIntro}</PageHeader>
      {mine.items.length ? (
        <ul className="flex flex-col divide-y divide-line-soft rounded-2xl border border-line bg-white shadow-card dark:bg-panel">
          {mine.items.map((e) => {
            const p = percent(e.score);
            const [Ico, cta] = e.status === 'completed' ? [Eye, t.review] : e.status === 'in_progress' ? [RotateCcw, t.resume] : [Play, t.start];
            return (
              <li key={e.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium" dir="auto">
                    {e.title}
                  </span>
                  <span className="truncate text-sm text-subtle">
                    <span dir="auto">{e.courseTitle}</span> · {t.progressStatus[e.status]} · {p === null ? t.answered.replace('{n}', String(e.currentIndex)).replace('{total}', String(e.total)) : t.score.replace('{p}', String(p))}
                  </span>
                </div>
                <Link href={`/${lang}/exercises/${e.id}`} className={buttonVariants({ size: 'sm', variant: e.status === 'completed' ? 'outline' : 'default', className: 'rounded-xl' })}>
                  <Ico className="rtl:-scale-x-100" aria-hidden="true" />
                  {cta}
                </Link>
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
