import { notFound } from 'next/navigation';
import { Page, PageHeader } from '@/components/page-layout';
import { OrganizationClasses } from '@/features/organizations/OrganizationClasses';
import { getOrganizationClasses } from '@/features/organizations/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

/** An organization's classes: students and the courses assigned to each class. */
export default async function OrganizationClassesPage({ params }: PageProps<'/[lang]/organization/classes'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [{ organizations: t }, classes] = await Promise.all([getDictionary(lang), getOrganizationClasses()]);
  return (
    <Page>
      <PageHeader title={t.classesTitle} />
      <OrganizationClasses t={t} initial={classes} />
    </Page>
  );
}
