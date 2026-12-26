import { notFound } from 'next/navigation';
import { Page, PageHeader } from '@/components/page-layout';
import { MyLearning } from '@/features/courses/MyLearning';
import { ClassInviteBanner } from '@/features/organizations/OrganizationClasses';
import { getMyClasses } from '@/features/organizations/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { getUser } from '@/lib/session';

export default async function StudentHome({ params }: PageProps<'/[lang]/student'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [{ workspace: t, community, organizations }, user] = await Promise.all([getDictionary(lang), getUser()]);
  // Class requests are student-only (the backend route is too); other roles skip the call.
  const classes = user?.role === 'student' ? await getMyClasses() : null;
  return (
    <Page>
      <PageHeader title={t.studentWelcome.replace('{name}', user?.displayName ?? '')}>{t.studentIntro}</PageHeader>
      {classes ? <ClassInviteBanner t={organizations} initial={classes} /> : null}
      <MyLearning t={community} lang={lang} />
    </Page>
  );
}
