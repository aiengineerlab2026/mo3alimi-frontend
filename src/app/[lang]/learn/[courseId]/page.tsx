import { notFound, redirect } from 'next/navigation';
import { LessonMaterial } from '@/features/courses/CommunityActions';
import { getOverview } from '@/features/courses/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

export default async function Learn({ params }: PageProps<'/[lang]/learn/[courseId]'>) {
  const { lang, courseId } = await params;
  if (!isLocale(lang)) notFound();
  const [{ courses }, overview] = await Promise.all([getDictionary(lang), getOverview(courseId)]);
  // Only members learn here (the backend enforces it too); others go to the course page to join or manage it.
  if (!overview.joined) redirect(`/${lang}/explore/${courseId}`);
  return <LessonMaterial t={courses} />;
}
