import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/page-layout';
import { LessonCreateForm } from '@/features/courses/LessonCreateForm';
import { getCourse } from '@/features/courses/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

/** A new lesson is one form in the workspace; the backend validates and authorizes it. */
export default async function NewLessonPage({ params }: PageProps<'/[lang]/teacher/courses/[courseId]/lessons/new'>) {
  const { lang, courseId } = await params;
  if (!isLocale(lang)) notFound();
  const [{ courses: t }, { course }] = await Promise.all([getDictionary(lang), getCourse(courseId)]);
  return (
    <div className="flex h-full min-w-0 flex-col p-6 lg:p-8">
      <PageHeader title={t.addLesson}>
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm">
          <Link href={`/${lang}/teacher/courses`} className="hover:underline">
            {t.myCourses}
          </Link>
          <ChevronRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
          <Link href={`/${lang}/teacher/courses/${course.id}`} className="text-brand hover:underline" dir="auto">
            {course.title}
          </Link>
        </nav>
      </PageHeader>
      <LessonCreateForm t={t} lang={lang} courseId={course.id} />
    </div>
  );
}
