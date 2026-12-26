import { BookOpen, Check, ChevronDown, ChevronLeft, Eye, Globe, Lock } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Page } from '@/components/page-layout';
import { buttonVariants } from '@/components/ui/button';
import { JoinActions } from '@/features/courses/CommunityActions';
import { ProgressBar, RatingChip } from '@/features/courses/CommunityViews';
import { getOverview } from '@/features/courses/server';
import { courseImageSrc } from '@/features/courses/types';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

/** Part titles shown per lesson before "+N more". */
const PREVIEW_PARTS = 6;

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
  const updated = new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(new Date(c.updatedAt));
  return (
    <Page>
      <article className="flex max-w-3xl flex-col gap-4">
        <Link href={`/${lang}/explore`} className="flex items-center gap-1 self-start text-sm text-brand hover:underline">
          <ChevronLeft className="size-4 rtl:-scale-x-100" aria-hidden="true" />
          {t.allCourses}
        </Link>
        <header className="relative flex items-center gap-4 overflow-hidden rounded-[18px] bg-hero p-5 text-white">
          <span aria-hidden="true" className="absolute -end-16 -top-16 size-56 rounded-full bg-brand/70" />
          <span className="relative flex size-16 flex-none items-center justify-center overflow-hidden rounded-2xl bg-white text-brand">
            {/* eslint-disable-next-line @next/next/no-img-element -- private, session-authenticated image */}
            {logo ? <img src={logo} alt="" className="size-full object-cover" /> : <BookOpen className="size-7" aria-hidden="true" />}
          </span>
          <div className="relative flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="flex items-center gap-1 self-start rounded-full bg-white/15 px-2 py-0.5 text-xs font-medium">
              {c.visibility === 'public' ? <Globe className="size-3" aria-hidden="true" /> : <Lock className="size-3" aria-hidden="true" />}
              {t[c.visibility]}
            </span>
            <h1 className="text-2xl font-semibold tracking-tight break-words" dir="auto">
              {c.title}
            </h1>
            <p className="text-sm text-white/80">
              <Link href={`/${lang}/profile/${c.owner.id}`} className="hover:underline">
                {t.by.replace('{name}', c.owner.displayName)}
              </Link>
              {' · '}
              {t.updated.replace('{d}', updated)}
            </p>
          </div>
        </header>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {facts.map(([k, v]) => (
            <div key={k} className="rounded-2xl border border-line bg-white px-4 py-3 shadow-card dark:bg-panel">
              <dt className="text-xs text-subtle">{k}</dt>
              <dd className="truncate font-semibold" dir="auto" title={v}>
                {v}
              </dd>
            </div>
          ))}
        </dl>
        {c.description ? (
          <p className="whitespace-pre-line text-[15px] break-words text-subtle" dir="auto">
            {c.description}
          </p>
        ) : null}
        {c.invited && !c.joined ? <p className="rounded-xl bg-brand-soft px-3 py-2 text-sm text-brand">{t.invitedNote}</p> : null}
        {c.progress ? <ProgressBar t={t} progress={c.progress} /> : null}
        <JoinActions t={t} lang={lang} overview={c} />
        {c.lessons.length ? (
          <section aria-labelledby="outline-h" className="flex flex-col gap-2">
            <h2 id="outline-h" className="font-semibold">
              {t.outline}
            </h2>
            <ol className="flex flex-col divide-y divide-line-soft rounded-2xl border border-line bg-white shadow-card dark:bg-panel">
              {c.lessons.map((s, i) => {
                const href = `/${lang}/teacher/courses/${c.id}/lessons/${s.id}`;
                const more = s.partTitles.length - PREVIEW_PARTS;
                return (
                  <li key={s.id}>
                    <details className="group" open={i === 0}>
                      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                        {ticks[i]?.done ? tick('size-7') : <span className="flex size-7 flex-none items-center justify-center rounded-full bg-brand-soft text-xs font-semibold text-brand tabular-nums">{i + 1}</span>}
                        <span className="min-w-0 flex-1 truncate font-medium" dir="auto">
                          {s.title || '—'}
                        </span>
                        {(() => {
                          const e = p?.evaluations.find((x) => x.lessonId === s.id);
                          return e ? <RatingChip t={t} evaluation={e} /> : null;
                        })()}
                        <span className="text-xs text-subtle">{t.parts.replace('{n}', String(s.parts))}</span>
                        <ChevronDown className="size-4 text-subtle transition-transform group-open:rotate-180" aria-hidden="true" />
                      </summary>
                      <div className="flex flex-col gap-3 px-4 pb-4 ps-14 text-sm">
                        {s.summary ? (
                          <p className="text-subtle" dir="auto">
                            {s.summary}
                          </p>
                        ) : null}
                        <ol className="flex flex-col gap-2" dir="auto">
                          {s.partTitles.slice(0, PREVIEW_PARTS).map((p, j) => (
                            <li key={j} className="flex items-center gap-3">
                              {j < (ticks[i]?.partsDone ?? 0) ? tick('size-5') : <span className="flex size-5 flex-none items-center justify-center rounded-full bg-field text-[11px] text-subtle tabular-nums">{j + 1}</span>}
                              <span className="min-w-0 flex-1">{p}</span>
                            </li>
                          ))}
                        </ol>
                        {more > 0 ? (
                          canOpen ? (
                            <Link href={href} className="self-start text-brand hover:underline">
                              {t.moreParts.replace('{n}', String(more))}
                            </Link>
                          ) : (
                            <p className="text-subtle">{t.moreParts.replace('{n}', String(more))}</p>
                          )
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
    </Page>
  );
}
