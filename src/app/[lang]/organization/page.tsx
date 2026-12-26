import { notFound } from 'next/navigation';
import { Page, PageHeader } from '@/components/page-layout';
import { OrganizationTeachers } from '@/features/organizations/OrganizationActions';
import { getOrganizationOverview, getOrganizationTeachers } from '@/features/organizations/server';
import { getUser } from '@/lib/session';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

/** Organization home ("Organization overview" design): counts, a setup checklist and the organization's teachers. */
export default async function OrganizationHome({ params }: PageProps<'/[lang]/organization'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [{ organizations: t }, teachers, overview, user] = await Promise.all([getDictionary(lang), getOrganizationTeachers(), getOrganizationOverview(), getUser()]);
  return (
    <Page>
      <PageHeader title={user?.displayName ?? t.title}>{t.atGlance}</PageHeader>
      <OrganizationTeachers t={t} lang={lang} initial={teachers} overview={overview} />
    </Page>
  );
}
