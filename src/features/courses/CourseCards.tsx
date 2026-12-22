import { ArrowRight, BookOpen, Globe, Layers, Plus } from 'lucide-react';
import Link from 'next/link';
import { cn } from 'cn';
import { EmptyState } from '@/components/page-layout';
import type { Dictionary } from '@/i18n/get-dictionary';
import type { Course } from './types';

// Cover cards: each course gets a tinted cover; colours rotate so neighbours differ.
const COVERS = [
  { cover: 'bg-brand-soft', badge: 'bg-brand' },
  { cover: 'bg-amber-soft', badge: 'bg-amber' },
  { cover: 'bg-success-soft', badge: 'bg-success' },
] as const;

/** `newCourse` adds a dashed "New course" tile at the end (and replaces the empty state). */
export function CourseCards({ t, lang, courses, newCourse, empty }: { t: Dictionary['courses']; lang: string; courses: Course[]; newCourse?: { href: string; label: string }; empty?: string }) {
  if (!courses.length && !newCourse) return <EmptyState title={empty ?? t.noCourses} body={empty ? '' : t.noCoursesBody} />;
  return (
    <ul className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
      {courses.map((c, i) => {
        const tone = COVERS[i % COVERS.length] ?? COVERS[0];
        const published = c.status === 'published';
        return (
          <li key={c.id}>
            <Link
              href={`/${lang}/teacher/courses/${c.id}`}
              className="group flex h-full flex-col overflow-hidden rounded-[18px] border border-line bg-white shadow-card transition-[box-shadow,translate] hover:shadow-lift focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none motion-safe:hover:-translate-y-0.5 dark:bg-panel"
            >
              <div className={cn('relative h-[92px] flex-none', tone.cover)}>
                <span className={cn('absolute start-4 -bottom-5 flex size-12 items-center justify-center rounded-[14px] text-white ring-4 ring-white dark:ring-panel', tone.badge)}>
                  <BookOpen className="size-6" aria-hidden="true" />
                </span>
                <span
                  className={cn(
                    'absolute end-3 top-3 inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap',
                    published ? 'bg-success-soft text-success ring-1 ring-success/15' : 'bg-amber-soft text-[#7A4E06] ring-1 ring-amber/25',
                  )}
                >
                  <span className={cn('size-1.5 rounded-full', published ? 'bg-success' : 'bg-amber')} aria-hidden="true" />
                  {published ? t.published : t.draft}
                </span>
              </div>
              <div className="flex flex-1 flex-col gap-2 px-4 pt-[30px] pb-4">
                <p className="font-semibold break-words">{c.title}</p>
                {c.description ? <p className="line-clamp-2 text-[13px] leading-normal text-subtle">{c.description}</p> : null}
                <div className="mt-auto flex flex-wrap gap-x-3.5 gap-y-1.5 pt-1.5 text-[13px] text-subtle">
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <Layers className="size-3.5" aria-hidden="true" />
                    {c.sectionCount} {t.sections}
                  </span>
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <Globe className="size-3.5" aria-hidden="true" />
                    {c.language === 'ar' ? t.arabic : t.english}
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-end gap-1.5 border-t border-line-soft px-4 py-3 text-[13px] font-medium text-brand">
                {published ? t.open : t.continue}
                <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" aria-hidden="true" />
              </div>
            </Link>
          </li>
        );
      })}
      {newCourse ? (
        <li>
          <Link
            href={newCourse.href}
            className="flex h-full min-h-56 flex-col items-center justify-center gap-2 rounded-[18px] border-2 border-dashed border-line text-sm text-subtle transition-colors hover:border-brand-line hover:text-brand focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <Plus className="size-5" aria-hidden="true" />
            {newCourse.label}
          </Link>
        </li>
      ) : null}
    </ul>
  );
}
