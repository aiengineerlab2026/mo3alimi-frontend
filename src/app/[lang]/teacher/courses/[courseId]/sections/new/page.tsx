import { redirect } from 'next/navigation';
import { isLocale } from '@/i18n/config';
import { notFound } from 'next/navigation';

/** Section creation is a chat flow on the course page. */
export default async function NewSectionPage({ params }: PageProps<'/[lang]/teacher/courses/[courseId]/sections/new'>) {
  const { lang, courseId } = await params;
  if (!isLocale(lang)) notFound();
  redirect(`/${lang}/teacher/courses/${courseId}?build=1`);
}
