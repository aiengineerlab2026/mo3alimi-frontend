import { notFound } from 'next/navigation';
import { EmptyState, Page, PageHeader } from '@/components/page-layout';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { getUser } from '@/lib/session';

export default async function StudentHome({ params }: PageProps<'/[lang]/student'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [{ workspace: t }, user] = await Promise.all([getDictionary(lang), getUser()]);
  return (
    <Page>
      <PageHeader title={t.studentWelcome.replace('{name}', user?.displayName ?? '')}>{t.studentIntro}</PageHeader>
      <EmptyState title={t.noEnrollments} body={t.noEnrollmentsBody} />
    </Page>
  );
}
