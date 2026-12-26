import { BookOpen, Library, Lock, UserCheck } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { EmptyState } from '@/components/page-layout';
import type { Dictionary } from '@/i18n/get-dictionary';
import { progressText, type CourseCard, type Progress } from './community';
import { courseImageSrc } from './types';

type T = Dictionary['community'];

export function ProgressBar({ t, progress }: { t: T; progress: Progress }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between gap-2 text-xs text-ink-muted">
        <span>{progressText(progress, t)}</span>
        <span className="tabular-nums">{t.progress.replace('{p}', String(progress.percent))}</span>
      </div>
      <progress value={progress.percent} max={100} className="h-1.5 w-full overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-line-soft [&::-webkit-progress-value]:bg-brand [&::-moz-progress-bar]:bg-brand">
        {progress.percent}%
      </progress>
    </div>
  );
}

/** Course cards linking to each course's page. `badge`/`footer` add per-card extras (joined, progress, toggles). */
export function CourseCardGrid({
  t,
  lang,
  courses,
  empty,
  badge,
  footer,
}: {
  t: T;
  lang: string;
  courses: CourseCard[];
  empty?: { title: string; body: string };
  badge?: (c: CourseCard) => ReactNode;
  footer?: (c: CourseCard) => ReactNode;
}) {
  if (!courses.length) return empty ? <EmptyState title={empty.title} body={empty.body} /> : null;
  return (
    <ul className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
      {courses.map((c) => {
        const banner = courseImageSrc(c, 'banner');
        const logo = courseImageSrc(c, 'logo');
        return (
          <li key={c.id} className="flex flex-col overflow-hidden rounded-[18px] border border-line bg-white shadow-card dark:bg-panel">
            <Link href={`/${lang}/explore/${c.id}`} className="group flex flex-1 flex-col focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
              <div className="relative h-[110px] flex-none bg-brand-soft">
                {/* eslint-disable-next-line @next/next/no-img-element -- private, session-authenticated image */}
                {banner ? <img src={banner} alt="" className="absolute inset-0 size-full object-cover" /> : null}
                <span className="absolute start-4 -bottom-5 flex size-11 items-center justify-center overflow-hidden rounded-[14px] bg-brand text-white ring-4 ring-white dark:ring-panel">
                  {/* eslint-disable-next-line @next/next/no-img-element -- private, session-authenticated image */}
                  {logo ? <img src={logo} alt="" className="size-full bg-white object-cover" /> : <BookOpen className="size-5" aria-hidden="true" />}
                </span>
                <span className="absolute end-3 top-3 flex gap-1.5">{badge?.(c)}</span>
              </div>
              <div className="flex flex-1 flex-col gap-1 px-4 pt-7 pb-3">
                <p className="line-clamp-2 font-semibold group-hover:underline" dir="auto">
                  {c.title}
                </p>
                <p className="truncate text-sm text-subtle">
                  {t.by.replace('{name}', c.owner.displayName)} · {t.lessons.replace('{n}', String(c.lessonCount))}
                </p>
              </div>
            </Link>
            {footer ? <div className="border-t border-line-soft px-4 py-3">{footer(c)}</div> : null}
          </li>
        );
      })}
    </ul>
  );
}

const pill = 'flex items-center gap-1 rounded-full bg-white/95 px-2 py-0.5 text-xs font-medium text-ink shadow-card dark:bg-panel [&_svg]:size-3.5';
export const Badge = {
  joined: (t: T) => (
    <span className={pill}>
      <UserCheck aria-hidden="true" />
      {t.joined}
    </span>
  ),
  yours: (t: T) => <span className={pill}>{t.yours}</span>,
  library: (t: T) => (
    <span className={pill}>
      <Library aria-hidden="true" />
      {t.library}
    </span>
  ),
  private: (t: T) => (
    <span className={pill}>
      <Lock aria-hidden="true" />
      {t.private}
    </span>
  ),
};
