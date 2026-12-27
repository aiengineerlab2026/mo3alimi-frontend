import { ArrowRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { CloneTemplate, PublishExam } from '@/features/exams/ExamActions';
import { listExams, listTemplates } from '@/features/exams/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { getUser } from '@/lib/session';

const card = 'flex flex-col gap-1.5 rounded-xl bg-white p-3 shadow-card dark:bg-panel';
const tag = 'inline-flex h-[22px] max-w-full items-center truncate rounded-md px-2 text-[11.5px] font-medium';

/** One stage of the board: a dot, its name and count, then its cards (the column scrolls, the page does not). */
function Column({ title, dot, count, empty, children }: { title: string; dot: string; count: number; empty: string; children: ReactNode }) {
  return (
    <section className="flex min-h-0 min-w-0 flex-col gap-2 rounded-2xl bg-[#F3ECDF] p-2.5 dark:bg-field" aria-label={title}>
      <h2 className="flex flex-none items-center gap-2 px-1 text-[13px] font-semibold">
        <span className={`size-2 rounded-full ${dot}`} aria-hidden="true" />
        {title}
        <span className="font-normal text-ink-muted">{count}</span>
      </h2>
      {count ? <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">{children}</ul> : <p className="px-1 py-4 text-center text-[12.5px] text-subtle">{empty}</p>}
    </section>
  );
}

/** The teacher's exams as a board: drafts to publish, published ones with results at a glance, and the library organizations clone from. */
export default async function ExamsPage({ params }: PageProps<'/[lang]/teacher/exams'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const user = await getUser();
  const library = user?.role === 'organization' || user?.role === 'admin';
  const [{ exams: x }, exams, templates] = await Promise.all([getDictionary(lang), listExams(), library ? listTemplates() : null]);
  const inLibrary = new Set(templates?.items.map((e) => e.id));
  const drafts = exams.items.filter((e) => e.status === 'draft');
  const published = exams.items.filter((e) => e.status === 'published' && !inLibrary.has(e.id)); // an admin's published exams are the library
  const mine = new Set(exams.items.map((e) => e.id));
  const date = new Intl.DateTimeFormat(lang, { dateStyle: 'medium' });
  const course = (title: string | null) => <span className={`${tag} self-start bg-field text-ink-muted`} dir="auto">{title ?? x.noCourse}</span>;
  const title = (id: string, text: string) => (
    <Link href={`/${lang}/teacher/exams/exam/${id}`} className="text-[13.5px] font-semibold break-words hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none" dir="auto">
      {text}
    </Link>
  );

  return (
    <div className="flex h-full min-h-0 flex-col gap-4 p-6 lg:p-8">
      <header className="flex flex-none flex-wrap items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="text-[26px] font-bold tracking-tight">{x.title}</h1>
          <p className="text-sm text-subtle">{library ? x.boardIntro : x.intro}</p>
        </div>
        <Link href={`/${lang}/teacher/exams/exam/new`} className={buttonVariants({ className: 'rounded-[10px]' })}>
          <Plus aria-hidden="true" />
          {x.create}
        </Link>
      </header>

      <div className={`grid min-h-0 flex-1 gap-2.5 md:auto-rows-[minmax(0,1fr)] ${templates ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
        <Column title={x.status.draft} dot="bg-subtle" count={drafts.length} empty={x.emptyBody}>
          {drafts.map((e) => (
            <li key={e.id} className={card}>
              {course(e.courseTitle)}
              {title(e.id, e.title)}
              <span className="text-xs text-ink-muted">{[x.questionsN.replace('{n}', String(e.questions)), x.marksN.replace('{n}', String(e.totalMarks)), e.dueAt ? x.dueOn.replace('{d}', date.format(e.dueAt)) : null].filter(Boolean).join(' · ')}</span>
              <PublishExam t={x} id={e.id} disabled={!e.questions} />
            </li>
          ))}
        </Column>

        <Column title={x.status.published} dot="bg-brand" count={published.length} empty={x.noPublished}>
          {published.map((e) => (
            <li key={e.id} className={card}>
              {course(e.courseTitle)}
              {title(e.id, e.title)}
              <span className="text-xs text-ink-muted">
                {[x.questionsN.replace('{n}', String(e.questions)), x.takenN.replace('{n}', String(e.students)), e.avgPercent === null ? null : x.avg.replace('{p}', String(e.avgPercent))].filter(Boolean).join(' · ')}
              </span>
              {e.needsReview ? <span className="text-xs font-medium text-[#7A4E06] dark:text-amber">{x.reviewN.replace('{n}', String(e.needsReview))}</span> : null}
              <Link href={`/${lang}/teacher/exams/exam/${e.id}`} className="inline-flex items-center gap-1 self-start text-xs text-brand hover:underline">
                {x.openResults}
                <ArrowRight className="size-3 rtl:-scale-x-100" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </Column>

        {templates ? (
          <Column title={x.inLibrary} dot="bg-violet" count={templates.items.length} empty={x.libraryEmpty}>
            {templates.items.map((e) => (
              <li key={e.id} className={card}>
                <span className={`${tag} self-start bg-violet-soft text-violet`}>{x.inLibrary}</span>
                {mine.has(e.id) ? title(e.id, e.title) : <strong className="text-[13.5px] font-semibold break-words" dir="auto">{e.title}</strong>}
                <span className="text-xs text-ink-muted" dir="auto">
                  {[mine.has(e.id) ? x.byYou : x.byOwner.replace('{name}', e.owner), x.questionsN.replace('{n}', String(e.questions)), x.marksN.replace('{n}', String(e.totalMarks))].join(' · ')}
                </span>
                {user?.role === 'organization' ? <CloneTemplate t={x} lang={lang} id={e.id} /> : null}
              </li>
            ))}
          </Column>
        ) : null}
      </div>
    </div>
  );
}
