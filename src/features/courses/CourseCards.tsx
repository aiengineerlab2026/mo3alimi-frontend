import { ArrowRight, BookOpen, Loader2, Plus } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import Link from 'next/link';
import { cn } from 'cn';
import { EmptyState } from '@/components/page-layout';
import type { Dictionary } from '@/i18n/get-dictionary';
import { DeleteCourseButton } from './DeleteCourseButton';
import { RefreshWhileImagesPending } from './RefreshWhileImagesPending';
import { courseImageSrc, type Course } from './types';

// "Big covers + numbers": a gradient cover (or the banner) per course; colours rotate so neighbours differ.
const COVERS = [
  { cover: 'bg-linear-135 from-[#0F2A5E] to-[#2456D6]', badge: 'bg-brand' },
  { cover: 'bg-linear-135 from-[#8B6A4A] to-[#E8D3B0]', badge: 'bg-amber' },
  { cover: 'bg-linear-135 from-[#1C6B3A] to-[#7CC49A]', badge: 'bg-success' },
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
    {/* Fixed-width cards (shrinking only on narrow screens): a wider panel, e.g. with the side nav collapsed, fits more of them. */}
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),20rem))] gap-3.5">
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
              className="group flex h-full flex-col overflow-hidden rounded-[20px] border border-[#EFE6D4] bg-white shadow-[0_14px_28px_-24px_rgba(20,26,38,.5)] transition-[box-shadow,translate] hover:shadow-lift focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none motion-safe:hover:-translate-y-0.5 dark:bg-panel"
            >
              <div className={cn('relative h-[170px] flex-none', tone.cover)}>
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
                <span className={cn('absolute start-3.5 -bottom-[22px] flex size-12 items-center justify-center overflow-hidden rounded-[14px] text-white shadow-[0_4px_10px_rgba(20,26,38,.15)] ring-[3px] ring-white dark:ring-panel', tone.badge)}>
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
                  {published ? t.published : t.draft}
                </span>
              </div>
              <div className="flex flex-1 flex-col gap-2 px-4 pt-[30px] pb-3.5">
                <span className="flex items-start gap-2">
                  <strong className="flex-1 text-lg font-bold break-words" dir="auto">
                    {c.title}
                  </strong>
                  <span className="inline-flex h-[22px] flex-none items-center rounded-md bg-[#F3F5F9] px-2 text-[11.5px] font-medium whitespace-nowrap text-ink-muted dark:bg-field">{c.access === 'owner' ? t.cardOwner : t.assignedAs[c.access]}</span>
                </span>
                {c.description ? (
                  <p className="line-clamp-2 text-[13px] leading-normal text-subtle" dir="auto">
                    {c.description}
                  </p>
                ) : null}
                <dl className="mt-auto flex border-y border-[#F3EEE4] py-2.5 dark:border-line">
                  {[
                    [t.lessons, c.lessonCount],
                    [t.parts, c.partCount],
                    [t.cardLearners, c.learnerCount],
                    [t.cardAvgProgress, c.avgProgress === null ? '—' : `${c.avgProgress}%`],
                  ].map(([k, v]) => (
                    <div key={String(k)} className="flex flex-1 flex-col-reverse gap-0.5">
                      <dt className="text-[11.5px] text-subtle">{k}</dt>
                      <dd className="text-base font-bold tabular-nums">{typeof v === 'number' ? new Intl.NumberFormat(lang).format(v) : v}</dd>
                    </div>
                  ))}
                </dl>
                {/* The action sits at the end; Delete (a sibling of the link) is placed over the start of this row. */}
                <div className="flex justify-end pt-0.5">
                  <span className={cn(buttonVariants({ size: 'sm' }), 'pointer-events-none h-[34px] rounded-[10px] px-3.5')}>
                    {published ? t.open : t.continue}
                    <ArrowRight className="rtl:-scale-x-100" aria-hidden="true" />
                  </span>
                </div>
              </div>
            </Link>
            {/* A sibling of the card link (a button can't sit inside a link), placed over its footer. Creators only. */}
            {c.access === 'owner' ? (
            <DeleteCourseButton
              courseId={c.id}
              label={`${t.deleteCourse}: ${c.title}`}
              confirmText={t.confirmDelete}
              failed={t.errors.UNKNOWN}
              className="absolute start-3 bottom-3.5 rounded-lg text-subtle hover:bg-danger-soft hover:text-danger"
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
