import { ClipboardList } from 'lucide-react';
import { notFound } from 'next/navigation';
import { Page, PageHeader } from '@/components/page-layout';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

// ponytail: exam builder lands in the assessments increment; this page says so instead of faking it.
export default async function ExamsPage({ params }: PageProps<'/[lang]/teacher/exams'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { courses: t } = await getDictionary(lang);
  return (
    <Page>
      <PageHeader title={t.examsTitle} />
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line bg-field p-10 text-center">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-amber-soft text-[#7A4E06]">
          <ClipboardList className="size-7" aria-hidden="true" />
        </span>
        <p className="text-lg font-semibold">{t.examsSoon}</p>
        <p className="max-w-prose text-sm text-subtle">{t.examsSoonBody}</p>
      </div>
    </Page>
  );
}
