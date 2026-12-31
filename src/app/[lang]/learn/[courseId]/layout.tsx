import { notFound } from 'next/navigation';
import { CourseLesson } from '@/features/courses/CommunityActions';
import { getOverview } from '@/features/courses/server';
import { RoleLayout } from '@/features/shell/RoleLayout';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

export const metadata = { robots: { index: false } };

/** A joined course: the lesson (tutor chat) in the chat panel, its material in the main panel. */
export default async function Layout({ children, params }: LayoutProps<'/[lang]/learn/[courseId]'>) {
  const { lang, courseId } = await params;
  if (!isLocale(lang)) notFound();
  // The tutor speaks under the course owner's name (the backend decides whether the caller may see the course).
  const [{ learning, exercises, chat }, course] = await Promise.all([getDictionary(lang), getOverview(courseId)]);
  return (
    <RoleLayout lang={lang} role="any" chat={<CourseLesson key={courseId} t={learning} exercises={exercises} chat={chat} lang={lang} courseId={courseId} tutor={course.owner.displayName} />}>
      {children}
    </RoleLayout>
  );
}
