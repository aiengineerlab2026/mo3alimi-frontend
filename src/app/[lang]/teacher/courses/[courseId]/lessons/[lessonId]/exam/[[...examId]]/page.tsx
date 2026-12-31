import { notFound } from 'next/navigation';
import { LessonWorkspace } from '@/features/courses/LessonWorkspace';
import { isLocale } from '@/i18n/config';

/** The lesson's Exam tab: /exam (its first exam), /exam/:id, or /exam/new. Same page as Parts, switched in memory. */
export default async function LessonExamPage({ params }: PageProps<'/[lang]/teacher/courses/[courseId]/lessons/[lessonId]/exam/[[...examId]]'>) {
  const { lang, courseId, lessonId, examId: rest } = await params;
  if (!isLocale(lang) || (rest?.length ?? 0) > 1) notFound();
  return <LessonWorkspace lang={lang} courseId={courseId} lessonId={lessonId} tab="exam" examParam={rest?.[0]} />;
}
