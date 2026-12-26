import { ArrowRight, BookOpen, Globe, GraduationCap, Layers, Loader2, Plus } from 'lucide-react';
import Link from 'next/link';
import { cn } from 'cn';
import { EmptyState } from '@/components/page-layout';
import type { Dictionary } from '@/i18n/get-dictionary';
import { DeleteCourseButton } from './DeleteCourseButton';
import { RefreshWhileImagesPending } from './RefreshWhileImagesPending';
import { courseImageSrc, type Course } from './types';

// Cover cards: each course gets a tinted cover; colours rotate so neighbours differ.
const COVERS = [
  { cover: 'bg-brand-soft', badge: 'bg-brand' },
  { cover: 'bg-amber-soft', badge: 'bg-amber' },
  { cover: 'bg-success-soft', badge: 'bg-success' },
] as const;

/** `newCourse` adds a dashed "New course" tile at the end (and replaces the empty state). */
export function CourseCards({ t, lang, courses, newCourse, empty }: { t: Dictionary['courses']; lang: string; courses: Course[]; newCourse?: { href: string; label: string }; empty?: string }) {
  if (!courses.length && !newCourse) return <EmptyState title={empty ?? t.noCourses} body={empty ? '' : t.noCoursesBody} />;
  // A course created in the last 2 minutes without both images: they are still being drawn.
  // eslint-disable-next-line react-hooks/purity -- server-rendered once per request; the client re-checks on refresh
  const now = Date.now();
  const recent = (c: Course) => now - c.createdAt.getTime() < 120_000;
  const pending = courses.some((c) => (!c.logoAt || !c.bannerAt) && recent(c));
  return (
    <>
    <RefreshWhileImagesPending pending={pending} />
    <ul className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
      {courses.map((c, i) => {
        const tone = COVERS[i % COVERS.length] ?? COVERS[0];
        const published = c.status === 'published';
        const logo = courseImageSrc(c, 'logo');
        const banner = courseImageSrc(c, 'banner');
        // Still being drawn (new course): a loading state in its place.
        const drawing = { logo: !logo && recent(c), banner: !banner && recent(c) };
        return (
          <li key={c.id} className="relative">
            <Link
              href={`/${lang}/teacher/courses/${c.id}`}
              className="group flex h-full flex-col overflow-hidden rounded-[18px] border border-line bg-white shadow-card transition-[box-shadow,translate] hover:shadow-lift focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none motion-safe:hover:-translate-y-0.5 dark:bg-panel"
            >
              <div className={cn('relative h-[120px] flex-none', tone.cover)}>
                {banner || drawing.banner ? <span className="absolute inset-0 animate-pulse bg-ink/5" aria-hidden="true" /> : null}
                {banner ? (
                  // eslint-disable-next-line @next/next/no-img-element -- private, session-authenticated image
                  <img src={banner} alt="" className="absolute inset-0 size-full object-cover" />
                ) : drawing.banner ? (
                  <span role="status" className="absolute inset-0 flex items-center justify-center">
                    <Loader2 className="size-5 animate-spin text-ink-muted" aria-hidden="true" />
                    <span className="sr-only">{t.creatingImages}</span>
                  </span>
                ) : null}
                <span className={cn('absolute start-4 -bottom-5 flex size-12 items-center justify-center overflow-hidden rounded-[14px] text-white ring-4 ring-white dark:ring-panel', tone.badge)}>
                  {logo ? (
                    // The pulse shows until the image has loaded over it.
                    <span className="relative size-full bg-white">
                      <span className="absolute inset-0 animate-pulse bg-ink/10" aria-hidden="true" />
                      {/* eslint-disable-next-line @next/next/no-img-element -- private, session-authenticated image */}
                      <img src={logo} alt="" className="absolute inset-0 size-full object-cover" />
                    </span>
                  ) : drawing.logo ? (
                    <Loader2 className="size-5 animate-spin" aria-hidden="true" />
                  ) : (
                    <BookOpen className="size-6" aria-hidden="true" />
                  )}
                </span>
                <span
                  className={cn(
                    'absolute end-3 top-3 inline-flex h-6 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium whitespace-nowrap',
                    published ? 'bg-success-soft text-success ring-1 ring-success/15' : 'bg-amber-soft text-[#7A4E06] ring-1 ring-amber/25',
                  )}
                >
                  <span className={cn('size-1.5 rounded-full', published ? 'bg-success' : 'bg-amber')} aria-hidden="true" />
                  {c.access !== 'owner' ? t.assignedAs[c.access] : published ? t.published : t.draft}
                </span>
              </div>
              <div className="flex flex-1 flex-col gap-2 px-4 pt-[30px] pb-4">
                <p className="font-semibold break-words">{c.title}</p>
                {c.description ? <p className="line-clamp-2 text-[13px] leading-normal text-subtle">{c.description}</p> : null}
                <div className="mt-auto flex flex-wrap gap-x-3.5 gap-y-1.5 pt-1.5 text-[13px] text-subtle">
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    <Layers className="size-3.5" aria-hidden="true" />
                    {c.lessonCount} {t.lessons}
                  </span>
                  {c.grade ? (
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      <GraduationCap className="size-3.5 flex-none" aria-hidden="true" />
                      <span className="sr-only">{t.grade}: </span>
                      <span className="truncate" dir="auto">{c.grade}</span>
                    </span>
                  ) : null}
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
            {/* A sibling of the card link (a button can't sit inside a link), placed over its footer. Creators only. */}
            {c.access === 'owner' ? (
            <DeleteCourseButton
              courseId={c.id}
              label={`${t.deleteCourse}: ${c.title}`}
              confirmText={t.confirmDelete}
              failed={t.errors.UNKNOWN}
              className="absolute start-2.5 bottom-2 rounded-lg text-subtle hover:bg-danger-soft hover:text-danger"
            />
            ) : null}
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
    </>
  );
}
