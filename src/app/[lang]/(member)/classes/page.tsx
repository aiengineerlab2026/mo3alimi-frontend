import { notFound, redirect } from 'next/navigation';
import { Page, PageHeader } from '@/components/page-layout';
import { MyClassesList } from '@/features/organizations/OrganizationClasses';
import { getMyClasses } from '@/features/organizations/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { getUser, homeFor } from '@/lib/session';

/** A student's classes and pending class requests. */
export default async function MyClasses({ params }: PageProps<'/[lang]/classes'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const user = await getUser();
  if (user && user.role !== 'student') redirect(homeFor(lang, user.role));
  const [{ organizations: t }, mine] = await Promise.all([getDictionary(lang), getMyClasses()]);
  return (
    <Page>
      <PageHeader title={t.myClassesTitle}>{t.myClassesIntro}</PageHeader>
      <MyClassesList t={t} initial={mine} />
    </Page>
  );
}
