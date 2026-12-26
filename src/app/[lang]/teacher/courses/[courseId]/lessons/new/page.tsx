import { redirect } from 'next/navigation';
import { isLocale } from '@/i18n/config';
import { notFound } from 'next/navigation';

/** Lesson creation is a chat flow on the course page. */
export default async function NewLessonPage({ params }: PageProps<'/[lang]/teacher/courses/[courseId]/lessons/new'>) {
  const { lang, courseId } = await params;
  if (!isLocale(lang)) notFound();
  redirect(`/${lang}/teacher/courses/${courseId}?build=1`);
}
