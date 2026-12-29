import { notFound } from 'next/navigation';
import { getHomeCourses } from '@/features/courses/home-courses';
import { OrganizationInviteBanner } from '@/features/organizations/OrganizationActions';
import { getMyOrganizations } from '@/features/organizations/server';
import { HomePanel, searchCourses } from '@/features/public/PublicHome';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { getUser } from '@/lib/session';

/** Same panel as the visitor home: the pitch, then every published course; the call to action creates a course. */
export default async function TeacherHome({ params, searchParams }: PageProps<'/[lang]/teacher'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [d, user, all] = await Promise.all([getDictionary(lang), getUser(), getHomeCourses()]);
  // Organization invitations are teacher-only (organization and admin accounts also use this area).
  const organizations = user?.role === 'teacher' ? await getMyOrganizations() : null;
  const { q, courses } = searchCourses(all, (await searchParams).q);
  const newHref = `/${lang}/teacher/courses/new`;
  return (
    <HomePanel
      lang={lang}
      p={d.public}
      courses={courses}
      q={q}
      action={`/${lang}/teacher`}
      cta={{ href: newHref, label: d.courses.createCourse }}
      yourCourse={newHref}
      notice={organizations ? <OrganizationInviteBanner t={d.organizations} initial={organizations} /> : null}
    />
  );
}
