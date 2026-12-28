import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/page-layout';
import { CourseCreateForm } from '@/features/courses/CourseCreateForm';
import { getCertLabels } from '@/features/courses/server';
import { getUser } from '@/lib/session';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

/** A new course is one form in the workspace; the backend validates and authorizes it. */
export default async function NewCoursePage({ params }: PageProps<'/[lang]/teacher/courses/new'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [{ courses: t }, labels, user] = await Promise.all([getDictionary(lang), getCertLabels(), getUser()]);
  return (
    <div className="flex h-full min-w-0 flex-col p-6 lg:p-8">
      <PageHeader title={t.newCourse}>{t.form.basicsIntro}</PageHeader>
      <CourseCreateForm t={t} lang={lang} cert={{ labels, teacher: user?.displayName ?? '' }} />
    </div>
  );
}
