import { BookOpen, Check, ChevronDown, ChevronLeft, ChevronUp, Eye, Globe, Layers, ListOrdered, Lock, Sparkles, X } from 'lucide-react';
import { cn } from 'cn';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { buttonVariants } from '@/components/ui/button';
import { JoinActions } from '@/features/courses/CommunityActions';
import { ProgressBar, RatingChip } from '@/features/courses/CommunityViews';
import { getOverview } from '@/features/courses/server';
import { courseImageSrc } from '@/features/courses/types';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

/** Part titles shown per lesson before "+N more". */
const PREVIEW_PARTS = 4;

export default async function CourseOverview({ params }: PageProps<'/[lang]/explore/[courseId]'>) {
  const { lang, courseId } = await params;
  if (!isLocale(lang)) notFound();
  const [{ community: t }, c] = await Promise.all([getDictionary(lang), getOverview(courseId)]);
  const logo = courseImageSrc(c, 'logo');
  // Staff and organizations previewing a library course open the full lesson, read-only for those who can't edit it.
  const canOpen = c.isOwner || c.canDuplicate;
  const parts = c.lessons.reduce((n, s) => n + s.parts, 0);
  const facts = [
    [t.factLessons, String(c.lessons.length)],
    [t.factParts, String(parts)],
    [t.factGrade, c.grade || c.targetAudience || '—'],
    [t.factLanguage, new Intl.DisplayNames([lang], { type: 'language' }).of(c.language) ?? c.language],
  ] as const;
  // Progress counts only lessons with parts; map each outline lesson to that index to tick what the learner finished.
  const p = c.progress;
  let learnable = -1;
  const ticks = c.lessons.map((s) => {
    const k = s.parts > 0 ? ++learnable : -1;
    const done = !!p && k >= 0 && (p.status === 'finished' || (p.status === 'active' && k < p.lessonIndex));
    return { done, partsDone: done ? s.parts : p?.status === 'active' && k === p.lessonIndex ? p.partIndex : 0 };
  });
  const tick = (size: string) => (
    <span className={`flex ${size} flex-none items-center justify-center rounded-full bg-success text-white`}>
      <Check className="size-3/5" strokeWidth={3} aria-hidden="true" />
      <span className="sr-only">{t.done}</span>
    </span>
  );
  // One syllabus part row: a tick once the learner finished it; part 1 lightly highlighted (where a learner starts).
  const partRow = (i: number, j: number, title: string) => (
    <li key={j} className={cn('flex items-center gap-3 rounded-[10px] px-2.5 py-[9px]', j === 0 && 'bg-[#F7F9FD] dark:bg-brand-soft/40')}>
      {j < (ticks[i]?.partsDone ?? 0) ? (
        tick('size-[26px]')
      ) : (
        <span className={cn('flex size-[26px] flex-none items-center justify-center rounded-lg text-xs font-semibold tabular-nums', j === 0 ? 'bg-brand-soft text-brand' : 'bg-[#F3F5F9] text-ink-muted dark:bg-field')}>{j + 1}</span>
      )}
      <span className="min-w-0 flex-1">{title}</span>
    </li>
  );
  const updated = new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(new Date(c.updatedAt));
  const banner = courseImageSrc(c, 'banner');
  const long = c.description.length > 240;
  const chip = 'inline-flex h-7 items-center gap-[5px] rounded-full border border-[#EFE6D4] bg-white px-[11px] text-[12.5px] whitespace-nowrap text-ink-muted dark:border-line dark:bg-panel';
  const size = (c.lessons.length === 1 ? t.includesOneLesson : t.includesParts).replace('{l}', String(c.lessons.length)).replace('{p}', String(parts));
  const includes = [
    [Layers, size],
    [Sparkles, t.includesTutor],
  ] as const;
  // "Clean (refined)": the course on the start side, the cover and Join in a card on the end side, the syllabus below.
  return (
    // Wide screens: the panel stays put; only the syllabus scrolls, full width under the course and its card.
    <div className="min-w-0 p-6 md:h-full lg:p-8">
      <article className="flex flex-col gap-4 md:h-full md:min-h-0">
        <Link href={`/${lang}/explore`} className="flex items-center gap-1 self-start text-[13.5px] font-medium text-brand hover:underline">
          <ChevronLeft className="size-4 rtl:-scale-x-100" aria-hidden="true" />
          {t.allCourses}
        </Link>
        <div className="flex flex-none flex-col-reverse items-start gap-[22px] md:flex-row">
          <div className="flex w-full min-w-0 flex-1 flex-col gap-3.5">
            <span className="flex flex-wrap gap-1.5">
              <span className={cn(chip, c.visibility === 'public' && 'border-[#D6E1F8] bg-brand-soft text-brand dark:border-brand-line dark:bg-brand-soft')}>
                {c.visibility === 'public' ? <Globe className="size-3" aria-hidden="true" /> : <Lock className="size-3" aria-hidden="true" />}
                {t[c.visibility]}
              </span>
              {facts.slice(2).map(([k, v]) =>
                v === '—' ? null : (
                  <span key={k} className={cn(chip, 'max-w-full truncate')} dir="auto" title={v}>
                    <span className="sr-only">{k}: </span>
                    {v}
                  </span>
                ),
              )}
            </span>
            <h1 className="text-[34px] leading-tight font-bold tracking-[-0.02em] break-words" dir="auto">
              {c.title}
            </h1>
            <p className="flex flex-wrap items-center gap-2 text-[13.5px] text-ink-muted">
              <span className="flex size-[26px] flex-none items-center justify-center rounded-full bg-amber text-[11px] font-bold text-[#2A1A02]" aria-hidden="true">
                {c.owner.displayName.trim().charAt(0).toUpperCase()}
              </span>
              <Link href={`/${lang}/profile/${c.owner.id}`} className="hover:underline">
                {t.by.replace('{name}', c.owner.displayName)}
              </Link>
              <span aria-hidden="true">·</span>
              {t.updated.replace('{d}', updated)}
            </p>
            {c.description ? (
              // Clamped to 4 lines; a long one gets a CSS-only Read more / Show less toggle.
              <div className="flex flex-col gap-1">
                {long ? <input id="more-desc" type="checkbox" aria-label={t.readMore} className="peer sr-only" /> : null}
                <p className="line-clamp-4 text-sm leading-relaxed whitespace-pre-line break-words text-[#3D4657] peer-checked:line-clamp-none dark:text-ink-muted" dir="auto">
                  {c.description}
                </p>
                {long ? (
                  <>
                    <label htmlFor="more-desc" className="flex cursor-pointer items-center gap-1 self-start text-[13px] font-semibold text-brand peer-checked:hidden peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50">
                      {t.readMore}
                      <ChevronDown className="size-3.5" aria-hidden="true" />
                    </label>
                    <label htmlFor="more-desc" className="hidden cursor-pointer items-center gap-1 self-start text-[13px] font-semibold text-brand peer-checked:flex peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50">
                      {t.showLess}
                      <ChevronUp className="size-3.5" aria-hidden="true" />
                    </label>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
          <aside className="flex w-full flex-none flex-col gap-3.5 rounded-[20px] border border-[#EFE6D4] bg-white p-4 shadow-[0_18px_34px_-26px_rgba(20,26,38,.55)] md:w-[250px] dark:border-line dark:bg-panel">
            <div className="relative flex h-[118px] items-center justify-center overflow-hidden rounded-[14px] bg-linear-135 from-[#0F2A5E] to-brand">
              {/* eslint-disable-next-line @next/next/no-img-element -- private, session-authenticated image */}
              {banner ? <img src={banner} alt="" className="absolute inset-0 size-full object-cover" /> : null}
              <span className="relative flex size-12 items-center justify-center overflow-hidden rounded-[14px] bg-white text-brand shadow-[0_4px_10px_rgba(20,26,38,.15)]">
                {/* eslint-disable-next-line @next/next/no-img-element -- private, session-authenticated image */}
                {logo ? <img src={logo} alt="" className="size-full object-cover" /> : <BookOpen className="size-6" aria-hidden="true" />}
              </span>
            </div>
            {c.invited && !c.joined ? <p className="rounded-xl bg-brand-soft px-3 py-2 text-sm text-brand">{t.invitedNote}</p> : null}
            {c.progress ? <ProgressBar t={t} progress={c.progress} /> : null}
            <div className="[&_a]:h-[46px] [&_a]:w-full [&_a]:rounded-[13px] [&_a]:text-[15px] [&_button]:h-[46px] [&_button]:w-full [&_button]:rounded-[13px] [&_button]:text-[15px]">
              <JoinActions t={t} lang={lang} overview={c} />
            </div>
            {c.canJoin && !c.joined ? <span className="-mt-1 text-center text-xs text-ink-muted">{t.freeNote}</span> : null}
            <hr className="border-[#F1ECE2] dark:border-line-soft" />
            <strong className="text-sm">{t.courseIncludes}</strong>
            <ul className="flex flex-col gap-2.5 text-[13.5px]">
              {includes.map(([Icon, label]) => (
                <li key={label} className="flex items-center gap-2.5">
                  <Icon className="size-4 flex-none text-brand" aria-hidden="true" />
                  {label}
                </li>
              ))}
            </ul>
          </aside>
        </div>
        {c.lessons.length ? (
          <section aria-labelledby="outline-h" className="flex flex-col gap-2.5 md:min-h-0 md:flex-1">
            <div className="flex items-baseline gap-2.5">
              <h2 id="outline-h" className="text-[19px] font-bold">
                {t.syllabus}
              </h2>
              <span className="text-[13px] text-ink-muted">{size}</span>
            </div>
            <ol className="flex flex-col divide-y divide-[#F1ECE2] overflow-y-auto rounded-[18px] border border-[#EFE6D4] bg-white md:min-h-0 dark:divide-line-soft dark:border-line dark:bg-panel">
              {c.lessons.map((s, i) => {
                const href = `/${lang}/teacher/courses/${c.id}/lessons/${s.id}`;
                const more = s.partTitles.length - PREVIEW_PARTS;
                return (
                  <li key={s.id}>
                    <details className="group">
                      <summary className="flex cursor-pointer list-none items-start gap-3.5 px-[18px] py-4 group-open:border-b group-open:border-[#F1ECE2] group-open:bg-linear-90 group-open:from-[#F4F7FD] group-open:to-white dark:group-open:border-line-soft dark:group-open:from-brand-soft dark:group-open:to-panel [&::-webkit-details-marker]:hidden">
                        {ticks[i]?.done ? tick('size-8') : <span className="flex size-8 flex-none items-center justify-center rounded-full bg-brand-soft font-bold text-brand tabular-nums">{i + 1}</span>}
                        <span className="flex min-w-0 flex-1 flex-col gap-1">
                          <span className="text-[15.5px] font-semibold break-words" dir="auto">
                            {s.title || '—'}
                          </span>
                          {s.summary ? (
                            <span className="hidden text-[13px] leading-normal text-ink-muted group-open:block" dir="auto">
                              {s.summary}
                            </span>
                          ) : null}
                        </span>
                        {(() => {
                          const e = p?.evaluations.find((x) => x.lessonId === s.id);
                          return e ? <RatingChip t={t} evaluation={e} /> : null;
                        })()}
                        <span className="pt-1.5 text-[12.5px] whitespace-nowrap text-ink-muted">{t.parts.replace('{n}', String(s.parts))}</span>
                        <ChevronDown className="mt-1.5 size-4 flex-none text-subtle transition-transform group-open:rotate-180" aria-hidden="true" />
                      </summary>
                      <div className="flex flex-col gap-2 pt-2.5 pe-3.5 pb-3 ps-[60px] text-sm">
                        <ol className="flex flex-col gap-0.5" dir="auto">
                          {s.partTitles.slice(0, PREVIEW_PARTS).map((title, j) => partRow(i, j, title))}
                        </ol>
                        {more > 0 ? (
                          <>
                            {/* Native popover: opens without client JS; Esc, a click outside or Close dismisses it. */}
                            <button type="button" popoverTarget={`parts-${s.id}`} className="flex cursor-pointer items-center gap-1.5 self-start rounded-md px-2.5 text-[13px] font-semibold text-brand hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
                              <ListOrdered className="size-4" aria-hidden="true" />
                              {t.moreParts.replace('{n}', String(more))}
                            </button>
                            <div
                              id={`parts-${s.id}`}
                              popover="auto"
                              aria-labelledby={`parts-${s.id}-h`}
                              className="m-auto max-h-[85vh] w-[min(34rem,calc(100vw-2rem))] flex-col gap-3 rounded-2xl border border-[#EFE6D4] bg-white p-4 text-ink shadow-[0_24px_80px_rgba(15,23,42,.35)] backdrop:bg-ink/40 open:flex dark:border-line dark:bg-panel"
                            >
                              <div className="flex items-start gap-2">
                                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                                  <h3 id={`parts-${s.id}-h`} className="text-base font-semibold break-words" dir="auto">
                                    {s.title || '—'}
                                  </h3>
                                  <span className="text-[13px] text-ink-muted">{t.parts.replace('{n}', String(s.parts))}</span>
                                </span>
                                <button type="button" popoverTarget={`parts-${s.id}`} popoverTargetAction="hide" aria-label={t.close} title={t.close} className={buttonVariants({ variant: 'ghost', size: 'icon-sm', className: 'rounded-lg' })}>
                                  <X aria-hidden="true" />
                                </button>
                              </div>
                              <ol className="flex min-h-0 flex-col gap-0.5 overflow-y-auto text-sm" dir="auto">
                                {s.partTitles.map((title, j) => partRow(i, j, title))}
                              </ol>
                            </div>
                          </>
                        ) : null}
                        {canOpen ? (
                          <Link href={href} className={buttonVariants({ variant: 'outline', size: 'sm', className: 'self-start rounded-xl' })}>
                            <Eye aria-hidden="true" />
                            {t.openLesson}
                          </Link>
                        ) : null}
                      </div>
                    </details>
                  </li>
                );
              })}
            </ol>
          </section>
        ) : null}
      </article>
    </div>
  );
}
