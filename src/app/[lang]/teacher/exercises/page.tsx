import { ClipboardList, Users } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cn } from 'cn';
import { EmptyState, Page } from '@/components/page-layout';
import { buttonVariants } from '@/components/ui/button';
import { listExercises } from '@/features/exercises/server';
import { percent, type exerciseListSchema } from '@/features/exercises/schemas';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import type { z } from 'zod';

type Item = z.output<typeof exerciseListSchema>['items'][number];
const FILTERS = ['all', 'assigned', 'finished', 'draft'] as const;
type Filter = (typeof FILTERS)[number];
/** Card state: an assigned exercise every learner finished counts as finished. */
const stateOf = (e: Item) => (e.status === 'assigned' && e.learners > 0 && e.completed >= e.learners ? 'finished' : e.status);
const matches = (f: Filter, e: Item) => f === 'all' || stateOf(e) === f || (f === 'draft' && (e.status === 'generating' || e.status === 'failed'));
const TONE = { assigned: 'bg-brand-soft text-brand-strong', finished: 'bg-success-soft text-success', draft: 'bg-field text-ink-muted', generating: 'bg-violet-soft text-violet', failed: 'bg-danger-soft text-danger' } as const;

/** Practice exercises the teacher made in the assistant chat, as cards with how far their learners got. */
export default async function ExercisesPage({ params, searchParams }: PageProps<'/[lang]/teacher/exercises'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const sp = await searchParams;
  const filter: Filter = FILTERS.find((f) => f === sp.f) ?? 'all';
  const [{ exercises: t }, exercises] = await Promise.all([getDictionary(lang), listExercises()]);
  const date = new Intl.DateTimeFormat(lang, { month: 'short', day: 'numeric' });
  const shown = exercises.items.filter((e) => matches(filter, e));
  return (
    <Page>
      <header className="mb-4 flex flex-wrap items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h1 className="text-2xl font-semibold tracking-tight break-words">{t.title}</h1>
          <p className="text-[15px] text-subtle">{t.intro}</p>
        </div>
        <Link href={`/${lang}/teacher/exercises/new`} className={buttonVariants({ className: 'rounded-[10px]' })}>
          <ClipboardList aria-hidden="true" />
          {t.create}
        </Link>
      </header>
      {exercises.items.length ? (
        <>
          {/* Filter chips are links (?f=), so the page stays a server component. */}
          <nav aria-label={t.title} className="mb-4 flex flex-wrap gap-1.5">
            {FILTERS.map((f) => (
              <Link
                key={f}
                href={f === 'all' ? `/${lang}/teacher/exercises` : `/${lang}/teacher/exercises?f=${f}`}
                aria-current={f === filter ? 'page' : undefined}
                className={cn(
                  'inline-flex h-[30px] items-center gap-1.5 rounded-full border px-3 text-[12.5px] focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none',
                  f === filter ? 'border-ink bg-ink text-white dark:border-white dark:bg-white dark:text-ink' : 'border-line bg-white text-ink-muted hover:text-ink dark:bg-panel',
                )}
              >
                {t.filters[f]} {exercises.items.filter((e) => matches(f, e)).length}
              </Link>
            ))}
          </nav>
          <ul className="-me-2 grid min-h-0 flex-1 auto-rows-min gap-3 overflow-y-auto pe-2 sm:grid-cols-2">
            {shown.map((e) => {
              const state = stateOf(e);
              const avg = percent(e.avgScore);
              // Questions answered across all learners (a finished learner counts every question).
              const done = e.learners && e.questions ? Math.round((e.answered / (e.learners * e.questions)) * 100) : 0;
              return (
                <li key={e.id}>
                  <Link
                    href={`/${lang}/teacher/exercises/${e.id}`}
                    className="flex h-full flex-col gap-2.5 rounded-2xl border border-[#EFE6D4] bg-white p-4 hover:border-brand-line focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none dark:border-line dark:bg-panel"
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <span className="flex flex-wrap gap-1.5">
                          <Tag className={e.kind === 'improvement' ? 'bg-danger-soft text-danger' : 'bg-amber-soft text-[#7A4E06]'}>{e.kind === 'improvement' ? t.improvementBadge : t.practiceBadge}</Tag>
                          <Tag className={TONE[state]}>{state === 'finished' ? t.filters.finished : t.status[state]}</Tag>
                        </span>
                        <strong className="truncate text-[15px] font-semibold" dir="auto">
                          {e.title || t.status.generating}
                        </strong>
                        <span className="truncate text-xs text-subtle" dir="auto">
                          {e.courseTitle}
                          {e.ownerName ? ` · ${t.byOwner.replace('{name}', e.ownerName)}` : ''}
                        </span>
                      </span>
                      <Ring percent={done} finished={state === 'finished'} />
                    </div>
                    <span className="flex min-w-0 items-center gap-2 text-[12.5px] text-ink-muted">
                      {e.people.length ? (
                        <span className="flex flex-none -space-x-2 rtl:space-x-reverse" aria-hidden="true">
                          {e.people.slice(0, 3).map((p) => (
                            <span key={p.id} className="flex size-[26px] items-center justify-center rounded-full bg-brand-soft text-[10px] font-semibold text-brand ring-2 ring-white dark:ring-panel">
                              {p.displayName.trim().charAt(0).toUpperCase()}
                            </span>
                          ))}
                        </span>
                      ) : (
                        <Users className="size-4 flex-none" aria-hidden="true" />
                      )}
                      <span className="truncate" dir="auto">
                        {e.people.length ? e.people.map((p) => p.displayName).join(', ') + (e.learners > e.people.length ? ` +${e.learners - e.people.length}` : '') : t.noLearners}
                      </span>
                    </span>
                    <span className="mt-auto flex items-center gap-2 border-t border-line-soft pt-2 text-xs text-subtle">
                      <span className="flex-1">
                        {e.status === 'assigned' ? [t.completedOf.replace('{n}', String(e.completed)).replace('{total}', String(e.learners)), avg === null ? null : t.avg.replace('{p}', String(avg))].filter(Boolean).join(' · ') : t.notAssigned}
                      </span>
                      {e.status === 'draft' && e.mine ? <span className="font-medium text-brand">{t.assign}</span> : <span>{date.format(e.createdAt)}</span>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <EmptyState title={t.empty} body={t.emptyBody} />
      )}
    </Page>
  );
}

function Tag({ className, children }: { className: string; children: React.ReactNode }) {
  return <span className={cn('inline-flex h-[22px] items-center rounded-md px-2 text-[11.5px] font-medium whitespace-nowrap', className)}>{children}</span>;
}

/** Completion ring: SVG attributes, not inline styles, so the nonce CSP allows it. */
function Ring({ percent: p, finished }: { percent: number; finished: boolean }) {
  const c = 2 * Math.PI * 21;
  return (
    <span className="relative flex size-[50px] flex-none items-center justify-center">
      <svg viewBox="0 0 50 50" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="25" cy="25" r="21" fill="none" strokeWidth="5" className="stroke-[#EFE8DA] dark:stroke-white/10" />
        <circle cx="25" cy="25" r="21" fill="none" strokeWidth="5" strokeLinecap="round" strokeDasharray={`${(p / 100) * c} ${c}`} className={p ? (finished ? 'stroke-success' : 'stroke-brand') : 'stroke-transparent'} />
      </svg>
      <span className="text-xs font-bold tabular-nums">{p}%</span>
    </span>
  );
}
