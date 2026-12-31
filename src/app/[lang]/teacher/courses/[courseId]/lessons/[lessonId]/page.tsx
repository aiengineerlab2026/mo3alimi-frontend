import { notFound } from 'next/navigation';
import { LessonWorkspace } from '@/features/courses/LessonWorkspace';
import { isLocale } from '@/i18n/config';

/** The lesson's Parts tab (the Exam tab is the same page, switched in memory). */
export default async function LessonPage({ params }: PageProps<'/[lang]/teacher/courses/[courseId]/lessons/[lessonId]'>) {
  const { lang, courseId, lessonId } = await params;
  if (!isLocale(lang)) notFound();
  return <LessonWorkspace lang={lang} courseId={courseId} lessonId={lessonId} tab="parts" />;
}
