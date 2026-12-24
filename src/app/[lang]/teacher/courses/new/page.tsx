import { notFound } from 'next/navigation';
import { NewCourseVoice } from '@/features/courses/NewCourseVoice';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { getVoice } from '@/features/courses/server';

/** Course creation runs in the assistant chat (TeacherAssistant); meanwhile the workspace asks for the narration voice once. */
export default async function NewCoursePage({ params }: PageProps<'/[lang]/teacher/courses/new'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [{ courses: t }, status] = await Promise.all([getDictionary(lang), getVoice()]);
  return <NewCourseVoice t={t} lang={lang} status={status} />;
}
