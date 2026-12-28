import { ArrowLeft } from 'lucide-react';
import { CertFrame } from '@/features/courses/certificate';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { buttonVariants } from '@/components/ui/button';
import { PrintButton } from '@/features/courses/PrintButton';
import { getCertificate, getCertLabels } from '@/features/courses/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

export const metadata = { robots: { index: false } };

/** A learner's completion certificate, on its own page (no app frame) so it prints cleanly. The backend issues it only to them, once finished. */
export default async function CertificatePage({ params }: PageProps<'/[lang]/certificate/[courseId]'>) {
  const { lang, courseId } = await params;
  if (!isLocale(lang)) notFound();
  const [{ community: t }, c, labels] = await Promise.all([getDictionary(lang), getCertificate(courseId), getCertLabels()]);
  const x = t.certificate;
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-page p-6 print:h-dvh print:min-h-0 print:justify-center print:bg-white print:p-0">
      <div className="flex w-full max-w-[1000px] flex-wrap items-center gap-2 print:hidden">
        <Link href={`/${lang}/learning`} className={buttonVariants({ variant: 'ghost', className: 'rounded-xl' })}>
          <ArrowLeft className="rtl:-scale-x-100" aria-hidden="true" />
          {x.back}
        </Link>
        <span className="flex-1" />
        <PrintButton label={x.print} />
      </div>
      <div className="print-certificate w-full max-w-[1000px] print:flex print:size-full print:max-w-none print:items-center print:justify-center">
        <CertFrame className="h-auto w-full" design={c.template === 'none' ? 'classic' : c.template} lang={lang} labels={labels} d={{ learner: c.learner, course: c.course, teacher: c.publisher, lessons: c.lessons, number: c.number, date: c.completedAt }} />
      </div>
    </main>
  );
}
