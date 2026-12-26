import { notFound, redirect } from 'next/navigation';
import { Page, PageHeader } from '@/components/page-layout';
import { MyOrganizationsList } from '@/features/organizations/OrganizationActions';
import { getMyOrganizations } from '@/features/organizations/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { getUser, homeFor } from '@/lib/session';

/** A teacher's organizations and pending organization requests. */
export default async function MyOrganizations({ params }: PageProps<'/[lang]/organizations'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const user = await getUser();
  if (user && user.role !== 'teacher') redirect(homeFor(lang, user.role));
  const [{ organizations: t }, mine] = await Promise.all([getDictionary(lang), getMyOrganizations()]);
  return (
    <Page>
      <PageHeader title={t.myOrganizationsTitle}>{t.myOrganizationsIntro}</PageHeader>
      <MyOrganizationsList t={t} initial={mine} />
    </Page>
  );
}
