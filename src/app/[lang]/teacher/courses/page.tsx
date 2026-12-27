import { Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cn } from 'cn';
import { Page } from '@/components/page-layout';
import { buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CourseCards } from '@/features/courses/CourseCards';
import { listCourses } from '@/features/courses/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { Label } from '@/components/ui/label';

const FILTERS = ['all', 'draft', 'published'] as const;

export default async function CoursesPage({ params, searchParams }: PageProps<'/[lang]/teacher/courses'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const sp = await searchParams;
  const status = FILTERS.find((f) => f === sp.status) ?? 'all';
  const q = (typeof sp.q === 'string' ? sp.q : '').trim().slice(0, 100);
  const [{ courses: t }, list] = await Promise.all([getDictionary(lang), listCourses(50)]);
  // ponytail: filters the first 50 in memory; move to the backend query when teachers have more.
  const count = { all: list.items.length, draft: list.items.filter((c) => c.status !== 'published').length, published: list.items.filter((c) => c.status === 'published').length };
  const needle = q.toLocaleLowerCase(lang);
  const shown = list.items.filter(
    (c) =>
      (status === 'all' || (status === 'published') === (c.status === 'published')) &&
      (!needle || `${c.title} ${c.description}`.toLocaleLowerCase(lang).includes(needle)),
  );
  const label = { all: t.filterAll, draft: t.filterDrafts, published: t.filterPublished };
  const href = (s: (typeof FILTERS)[number]) => {
    const p = new URLSearchParams();
    if (s !== 'all') p.set('status', s);
    if (q) p.set('q', q);
    const qs = p.toString();
    return `/${lang}/teacher/courses${qs ? `?${qs}` : ''}`;
  };
  return (
    <Page>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="flex-1 text-2xl font-semibold tracking-tight">{t.myCourses}</h1>
        <Link href={`/${lang}/teacher/courses/new`} className={cn(buttonVariants(), 'h-[38px] rounded-[10px] px-3.5 shadow-brand')}>
          <Plus aria-hidden="true" />
          {t.newCourse}
        </Link>
      </div>
      <div className="mb-5 flex flex-wrap items-center gap-2.5">
        <nav aria-label={t.myCourses} className="flex rounded-xl bg-field p-1">
          {FILTERS.map((f) => (
            <Link
              key={f}
              href={href(f)}
              aria-current={status === f ? 'page' : undefined}
              className={cn(
                'flex h-8 items-center gap-1.5 rounded-[9px] px-3 text-[13px] focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
                status === f ? 'bg-white font-medium shadow-card dark:bg-panel' : 'text-ink-muted hover:text-ink',
              )}
            >
              {label[f]} <span className="tabular-nums">{count[f]}</span>
            </Link>
          ))}
        </nav>
        <span className="flex-1" />
        <form role="search" action={`/${lang}/teacher/courses`} className="relative w-full sm:w-52">
          {status !== 'all' ? <input type="hidden" name="status" value={status} /> : null}
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden="true" />
          <Label htmlFor="course-search" className="font-normal leading-[inherit] text-[length:inherit] select-auto sr-only">
            {t.searchCourses}
          </Label>
          <Input
            id="course-search"
            type="search"
            name="q"
            defaultValue={q}
            maxLength={100}
            placeholder={t.searchCourses}
            className="h-[38px] rounded-[10px] bg-white ps-9 pe-3 text-[13px] dark:bg-panel"
          />
        </form>
      </div>
      <CourseCards t={t} lang={lang} courses={shown} empty={list.items.length ? t.noMatches : undefined} />
    </Page>
  );
}
