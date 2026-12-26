import { notFound } from 'next/navigation';
import { CourseLesson } from '@/features/courses/CommunityActions';
import { RoleLayout } from '@/features/shell/RoleLayout';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

export const metadata = { robots: { index: false } };

/** A joined course: the lesson (tutor chat) in the chat panel, its material in the main panel. */
export default async function Layout({ children, params }: LayoutProps<'/[lang]/learn/[courseId]'>) {
  const { lang, courseId } = await params;
  if (!isLocale(lang)) notFound();
  const { learning } = await getDictionary(lang);
  return (
    <RoleLayout lang={lang} role="any" chat={<CourseLesson key={courseId} t={learning} lang={lang} courseId={courseId} />}>
      {children}
    </RoleLayout>
  );
}
