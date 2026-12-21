import { notFound } from 'next/navigation';
import { EmptyState, Page } from '@/components/page-layout';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

// ponytail: placeholder for sections built in later phases (courses, exams, grading, analytics…).
export default async function Coming({ params }: PageProps<'/[lang]/student/[...slug]'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { workspace } = await getDictionary(lang);
  return (
    <Page>
      <EmptyState title={workspace.comingTitle} body={workspace.comingBody} />
    </Page>
  );
}
