import { notFound } from 'next/navigation';
import { getHomeCourses } from '@/features/courses/home-courses';
import { ClassInviteBanner } from '@/features/organizations/OrganizationClasses';
import { getMyClasses } from '@/features/organizations/server';
import { HomePanel, searchCourses } from '@/features/public/PublicHome';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { getUser } from '@/lib/session';

/** Same panel as the visitor home: the pitch, then every published course. */
export default async function StudentHome({ params, searchParams }: PageProps<'/[lang]/student'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [d, user, all] = await Promise.all([getDictionary(lang), getUser(), getHomeCourses()]);
  // Class requests are student-only (the backend route is too); other roles skip the call.
  const classes = user?.role === 'student' ? await getMyClasses() : null;
  const { q, courses } = searchCourses(all, (await searchParams).q);
  return <HomePanel lang={lang} p={d.public} courses={courses} q={q} action={`/${lang}/student`} notice={classes ? <ClassInviteBanner t={d.organizations} initial={classes} /> : null} />;
}
