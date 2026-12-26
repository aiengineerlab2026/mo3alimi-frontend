import { Plus } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { EmptyState, Page, PageHeader } from '@/components/page-layout';
import { buttonVariants } from '@/components/ui/button';
import { CloneTemplate } from '@/features/exams/ExamActions';
import { listExams, listTemplates } from '@/features/exams/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { getUser } from '@/lib/session';

const list = 'flex flex-col divide-y divide-line-soft rounded-2xl border border-line bg-white shadow-card dark:bg-panel';
const row = 'flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-field focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none';

/** The teacher's exams (with results at a glance), then the exam library for organizations and admins. Exercises have their own page. */
export default async function ExamsPage({ params }: PageProps<'/[lang]/teacher/exams'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const user = await getUser();
  const library = user?.role === 'organization' || user?.role === 'admin';
  const [{ exams: x }, exams, templates] = await Promise.all([getDictionary(lang), listExams(), library ? listTemplates() : null]);
  const date = new Intl.DateTimeFormat(lang, { dateStyle: 'medium' });
  return (
    <Page>
      <PageHeader title={x.title}>{x.intro}</PageHeader>
      <div className="mb-5 flex flex-wrap gap-2">
        <Link href={`/${lang}/teacher/exams/exam/new`} className={buttonVariants({ className: 'rounded-xl' })}>
          <Plus aria-hidden="true" />
          {x.create}
        </Link>
      </div>
      <div className="flex flex-col gap-6">
        <section className="flex flex-col gap-2">
          <h2 className="font-semibold">{x.mineHeading}</h2>
          {exams.items.length ? (
            <ul className={list}>
              {exams.items.map((e) => (
                <li key={e.id}>
                  <Link href={`/${lang}/teacher/exams/exam/${e.id}`} className={row}>
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium" dir="auto">
                        {e.title}
                      </span>
                      <span className="truncate text-sm text-subtle" dir="auto">
                        {[e.courseTitle, x.questionsN.replace('{n}', String(e.questions)), x.marksN.replace('{n}', String(e.totalMarks)), e.dueAt ? x.dueOn.replace('{d}', date.format(e.dueAt)) : null].filter(Boolean).join(' · ')}
                      </span>
                    </div>
                    <span className="text-sm text-ink-muted tabular-nums">
                      {e.status === 'draft'
                        ? x.status.draft
                        : [x.takenN.replace('{n}', String(e.students)), e.avgPercent === null ? null : x.avg.replace('{p}', String(e.avgPercent)), e.needsReview ? x.reviewN.replace('{n}', String(e.needsReview)) : null].filter(Boolean).join(' · ') || x.status.published}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title={x.empty} body={x.emptyBody} />
          )}
        </section>

        {templates ? (
          <section className="flex flex-col gap-2">
            <h2 className="font-semibold">{x.library}</h2>
            <p className="text-sm text-subtle">{user?.role === 'admin' ? x.libraryAdmin : x.libraryIntro}</p>
            {templates.items.length ? (
              <ul className={list}>
                {templates.items.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium" dir="auto">
                        {e.title}
                      </span>
                      <span className="truncate text-sm text-subtle" dir="auto">
                        {[e.owner, x.questionsN.replace('{n}', String(e.questions)), x.marksN.replace('{n}', String(e.totalMarks))].join(' · ')}
                      </span>
                    </div>
                    {user?.role === 'organization' ? <CloneTemplate t={x} lang={lang} id={e.id} /> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title={x.libraryEmpty} body="" />
            )}
          </section>
        ) : null}

      </div>
    </Page>
  );
}
