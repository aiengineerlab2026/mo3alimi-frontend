import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CourseSaveBar } from '@/features/courses/CourseSaveBar';
import { LessonEditor } from '@/features/courses/LessonEditor';
import { LessonReadOnly } from '@/features/courses/LessonReadOnly';
import { LessonTabs } from '@/features/courses/LessonTabs';
import { getCourse, getLesson, getVoice } from '@/features/courses/server';
import { listExams } from '@/features/exams/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

export default async function LessonPage({ params }: PageProps<'/[lang]/teacher/courses/[courseId]/lessons/[lessonId]'>) {
  const { lang, courseId, lessonId } = await params;
  if (!isLocale(lang)) notFound();
  const [{ courses: t, organizations }, { course, lessons }, detail, voice, mine] = await Promise.all([getDictionary(lang), getCourse(courseId), getLesson(lessonId), getVoice(), listExams().catch(() => ({ items: [] }))]);
  if (detail.lesson.courseId !== course.id) notFound();
  if (!detail.canEdit)
    return (
      <div className="flex h-full min-w-0 flex-col p-6 lg:p-8">
        {/* Breadcrumb: the course list, then this course's lessons. A library preview's list is Explore. */}
        <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1.5 text-sm">
          <Link href={course.access === 'viewer' ? `/${lang}/explore` : `/${lang}/teacher/courses`} className="text-subtle hover:underline">
            {course.access === 'viewer' ? t.allCourses : t.myCourses}
          </Link>
          <ChevronRight className="size-4 text-subtle rtl:-scale-x-100" aria-hidden="true" />
          <Link href={`/${lang}/teacher/courses/${course.id}`} className="text-brand hover:underline">
            {t.backToLessons}
          </Link>
        </nav>
        <LessonReadOnly t={t} note={course.access === 'viewer' ? organizations.libraryReadOnly : organizations.readOnly} detail={detail} />
      </div>
    );
  return (
    // Parts live in the chat; the workspace shows status (generating, failed) or the placeholder.
    <div className="flex h-full min-w-0 flex-col p-6 lg:p-8">
      <CourseSaveBar t={t} courseId={course.id} status={course.status} unsaved={lessons.filter((s) => s.status === 'review').length} />
      <LessonTabs t={t} base={`/${lang}/teacher/courses/${course.id}/lessons/${lessonId}`} active="parts" counts={{ parts: (detail.draft?.parts ?? detail.parts).length, questions: mine.items.filter((e) => e.lessonId === lessonId).reduce((n, e) => n + e.questions, 0) }} />
      <LessonEditor t={t} lang={lang} courseId={course.id} courseLang={course.language} courseTitle={course.title} hasVoice={!!voice.voice} initial={detail} />
    </div>
  );
}
