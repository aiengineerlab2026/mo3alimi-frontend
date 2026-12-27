import { ArrowLeft, Award } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Logo } from '@/components/brand/Logo';
import { buttonVariants } from '@/components/ui/button';
import { PrintButton } from '@/features/courses/PrintButton';
import { getCertificate } from '@/features/courses/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

export const metadata = { robots: { index: false } };

/** A learner's completion certificate, on its own page (no app frame) so it prints cleanly. The backend issues it only to them, once finished. */
export default async function CertificatePage({ params }: PageProps<'/[lang]/certificate/[courseId]'>) {
  const { lang, courseId } = await params;
  if (!isLocale(lang)) notFound();
  const [{ community: t }, c] = await Promise.all([getDictionary(lang), getCertificate(courseId)]);
  const x = t.certificate;
  const date = new Intl.DateTimeFormat(lang, { dateStyle: 'long' }).format(c.completedAt);
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-page p-6 print:bg-white print:p-0">
      <div className="flex w-full max-w-3xl flex-wrap items-center gap-2 print:hidden">
        <Link href={`/${lang}/learning`} className={buttonVariants({ variant: 'ghost', className: 'rounded-xl' })}>
          <ArrowLeft className="rtl:-scale-x-100" aria-hidden="true" />
          {x.back}
        </Link>
        <span className="flex-1" />
        <PrintButton label={x.print} />
      </div>
      <article className="flex aspect-[1.414] w-full max-w-3xl flex-col items-center justify-between rounded-3xl border-[10px] border-double border-brand/40 bg-white p-10 text-center text-ink shadow-card print:max-w-none print:rounded-none print:shadow-none">
        <Logo size="md" />
        <div className="flex flex-col items-center gap-3">
          <Award className="size-12 text-amber" aria-hidden="true" />
          <h1 className="text-3xl font-bold tracking-tight">{x.title}</h1>
          <p className="text-subtle">{x.certifies}</p>
          <p className="text-[34px] leading-tight font-semibold text-brand-strong" dir="auto">
            {c.learner}
          </p>
          <p className="text-subtle">{x.completed}</p>
          <p className="text-2xl font-semibold" dir="auto">
            {c.course}
          </p>
          <p className="text-sm text-subtle" dir="auto">
            {x.by.replace('{name}', c.publisher)} · {x.lessonsN.replace('{n}', String(c.lessons))}
          </p>
        </div>
        <div className="flex w-full flex-wrap items-end justify-between gap-3 text-sm text-ink-muted">
          <span>{x.on.replace('{d}', date)}</span>
          <span className="tabular-nums">{x.number.replace('{n}', c.number)}</span>
        </div>
      </article>
    </main>
  );
}
