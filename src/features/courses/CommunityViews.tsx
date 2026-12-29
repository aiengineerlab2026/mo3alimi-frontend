import { Award, BookOpen, GraduationCap, Library, Lock, Sparkles, UserCheck } from 'lucide-react';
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

type Evaluation = Progress['evaluations'][number];
const RATING_TONE = { excellent: 'bg-success-soft text-success', very_good: 'bg-brand-soft text-brand', good: 'bg-amber-soft text-[#7A4E06]', fair: 'bg-danger-soft text-danger' } as const;

/**
 * A lesson's evaluation with its score, plus a spark for good advanced questions. An unfinished lesson shows a
 * provisional rating of its completed questions only ("Good so far").
 */
export function RatingChip({ t, evaluation: e, lesson }: { t: T; evaluation: Evaluation; lesson?: number }) {
  const rating = e.rating;
  if (!rating) return null;
  // Before any question is done (or in a lesson without questions) the rating counts the parts understood.
  const byParts = e.completed ? !e.questions : !e.completedQuestions;
  const score = byParts
    ? t.evalParts.replace('{c}', String(e.understoodParts)).replace('{q}', String(e.completedParts))
    : t.evalScore.replace('{c}', String(e.correct)).replace('{q}', String(e.completed ? e.questions : e.completedQuestions));
  const label = `${lesson ? `${t.evalLesson.replace('{n}', String(lesson))} · ` : ''}${e.completed ? t.ratings[rating] : t.ratingSoFar.replace('{r}', t.ratings[rating])}`;
  return (
    <span className={`inline-flex h-6 flex-none items-center gap-1 rounded-full px-2 text-xs font-medium whitespace-nowrap ${RATING_TONE[rating]} ${e.completed ? '' : 'ring-1 ring-current/25 ring-inset'}`} title={`${t.evaluation}: ${label} (${score})`}>
      <Award className="size-3.5" aria-hidden="true" />
      <span className="sr-only">{t.evaluation}: </span>
      {label}
      <span className="sr-only"> ({score})</span>
      {e.advancedQuestions ? (
        <>
          <Sparkles className="size-3.5" aria-hidden="true" />
          <span className="sr-only">{t.evalAdvanced}</span>
        </>
      ) : null}
    </span>
  );
}

/** Course cards linking to each course's page. `badge`/`footer` add per-card extras (joined, progress, toggles). */
/** At least two cards per row, more when the panel is wide. */
export const COURSE_GRID = 'grid grid-cols-[repeat(auto-fill,minmax(min(15rem,calc(50%-0.5rem)),1fr))] gap-4';

/** The first lesson titles of a course card, then "+N more". */
export function LessonTitles({ lessons: all, more }: { lessons: string[]; more: string }) {
  const lessons = all.filter(Boolean); // untitled drafts
  if (!lessons.length) return null;
  return (
    <ol className="flex list-inside list-decimal flex-col gap-0.5 text-[13px] text-ink-muted">
      {lessons.slice(0, 3).map((l, i) => (
        <li key={i} className="truncate" dir="auto">
          {l}
        </li>
      ))}
      {lessons.length > 3 ? <li className="list-none text-subtle">{more.replace('{n}', String(lessons.length - 3))}</li> : null}
    </ol>
  );
}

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
    <ul className={COURSE_GRID}>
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
                <LessonTitles lessons={c.lessons} more={t.moreLessons} />
                {c.grade ? (
                  <p className="flex min-w-0 items-center gap-1.5 text-sm text-subtle">
                    <GraduationCap className="size-3.5 flex-none" aria-hidden="true" />
                    <span className="sr-only">{t.grade}: </span>
                    <span className="truncate" dir="auto">{c.grade}</span>
                  </p>
                ) : null}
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
