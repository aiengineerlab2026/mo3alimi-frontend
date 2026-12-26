import { CircleCheck, Dumbbell, Eye, Play, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cn } from 'cn';
import { EmptyState, Page, PageHeader } from '@/components/page-layout';
import { buttonVariants } from '@/components/ui/button';
import { percent, type myExercisesSchema } from '@/features/exercises/schemas';
import { getMyExercises } from '@/features/exercises/server';
import { isLocale } from '@/i18n/config';
import { getDictionary, type Dictionary } from '@/i18n/get-dictionary';
import type { z } from 'zod';

type Item = z.output<typeof myExercisesSchema>['items'][number];
type T = Dictionary['exercises'];

/** Exercises teachers sent to the caller: the next one as a big card, the rest to do, then finished work with its score. */
export default async function MyExercises({ params }: PageProps<'/[lang]/exercises'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [{ exercises: t }, mine] = await Promise.all([getDictionary(lang), getMyExercises()]);
  // Next up: carry on with one already started, else the oldest not started.
  const open = mine.items.filter((e) => e.status !== 'completed').sort((a, b) => Number(b.status === 'in_progress') - Number(a.status === 'in_progress'));
  const [next, ...rest] = open;
  const done = mine.items.filter((e) => e.status === 'completed');
  const date = new Intl.DateTimeFormat(lang, { month: 'short', day: 'numeric' });
  const href = (e: Item) => `/${lang}/exercises/${e.id}`;
  return (
    <Page>
      <PageHeader title={t.mineTitle}>{t.mineIntro}</PageHeader>
      {mine.items.length ? (
        <div className="-me-2 flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pe-2">
          {next ? (
            <section aria-labelledby="next-up" className="flex flex-wrap items-center gap-5 rounded-[22px] border border-[#F1DFBE] bg-linear-135 from-white from-30% to-amber-soft p-[22px] dark:border-line dark:from-panel dark:to-panel">
              <Ring value={next.total ? Math.round((next.currentIndex / next.total) * 100) : 0} label={t.answered.replace('{n}', String(next.currentIndex)).replace('{total}', String(next.total))} />
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <span id="next-up" className="text-xs font-semibold tracking-[.08em] text-[#7A4E06] uppercase dark:text-amber">
                  {t.nextUp}
                </span>
                <strong className="text-[21px] font-bold break-words" dir="auto">
                  {next.title}
                </strong>
                <span className="text-[13px] text-subtle">
                  {t.questionCount.replace('{n}', String(next.total))} · <span dir="auto">{next.courseTitle}</span>
                </span>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  <Link href={href(next)} className={buttonVariants({ className: 'h-10 rounded-[10px]' })}>
                    {next.status === 'in_progress' ? <RotateCcw aria-hidden="true" /> : <Play className="rtl:-scale-x-100" aria-hidden="true" />}
                    {next.status === 'in_progress' ? t.resume : t.startPractice}
                  </Link>
                </div>
              </div>
            </section>
          ) : null}

          {rest.length ? (
            <Section title={t.tabs.todo} count={rest.length}>
              {rest.map((e) => (
                <Row key={e.id} e={e} t={t} href={href(e)} sub={`${e.courseTitle} · ${t.answered.replace('{n}', String(e.currentIndex)).replace('{total}', String(e.total))}`} />
              ))}
            </Section>
          ) : null}

          {done.length ? (
            <Section title={t.tabs.done} count={done.length}>
              {done.map((e) => (
                <Row key={e.id} e={e} t={t} href={href(e)} sub={`${t.doneOn.replace('{d}', date.format(e.createdAt))} · ${e.courseTitle}`} />
              ))}
            </Section>
          ) : null}
        </div>
      ) : (
        <EmptyState title={t.mineEmpty} body={t.mineEmptyBody} />
      )}
    </Page>
  );
}

function Section({ title, count, children }: { title: string; count: number; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="flex items-center gap-2 text-[15px] font-semibold">
        <span className="flex-1">{title}</span>
        <span className="text-[12.5px] font-normal text-subtle">{count}</span>
      </h2>
      {children}
    </section>
  );
}

function Row({ e, t, href, sub }: { e: Item; t: T; href: string; sub: string }) {
  const done = e.status === 'completed';
  const p = percent(e.score);
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-[#EFE6D4] bg-white p-3 dark:border-line dark:bg-panel">
      <span aria-hidden="true" className={cn('flex size-[38px] flex-none items-center justify-center rounded-[11px]', done ? 'bg-success-soft text-success' : 'bg-amber-soft text-alert')}>
        {done ? <CircleCheck className="size-5" /> : <Dumbbell className="size-5" />}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <strong className="truncate text-sm font-semibold" dir="auto">
          {e.title}
        </strong>
        <span className="truncate text-xs text-subtle" dir="auto">
          {sub}
        </span>
      </span>
      {done && p !== null ? <span className="rounded-md bg-success-soft px-2 py-0.5 text-[11.5px] font-medium text-success">{t.score.replace('{p}', String(p))}</span> : null}
      <Link href={href} className={buttonVariants({ size: 'sm', variant: done ? 'outline' : 'default', className: 'rounded-[10px]' })}>
        {done ? <Eye aria-hidden="true" /> : e.status === 'in_progress' ? <RotateCcw aria-hidden="true" /> : <Play className="rtl:-scale-x-100" aria-hidden="true" />}
        {done ? t.review : e.status === 'in_progress' ? t.resume : t.start}
      </Link>
    </div>
  );
}

/** Progress ring: SVG attributes, not inline styles, so the nonce CSP allows it. */
function Ring({ value, label }: { value: number; label: string }) {
  const c = 2 * Math.PI * 40;
  return (
    <span role="img" aria-label={label} className="relative flex size-[90px] flex-none items-center justify-center">
      <svg viewBox="0 0 90 90" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="45" cy="45" r="40" fill="none" strokeWidth="10" className="stroke-[#EFE8DA] dark:stroke-white/10" />
        <circle cx="45" cy="45" r="40" fill="none" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${(value / 100) * c} ${c}`} className={value ? 'stroke-amber' : 'stroke-transparent'} />
      </svg>
      <span className="text-[21px] font-bold tabular-nums">{value}%</span>
    </span>
  );
}
