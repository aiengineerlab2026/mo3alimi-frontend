import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CourseSaveBar } from '@/features/courses/CourseSaveBar';
import { LessonEditor } from '@/features/courses/LessonEditor';
import { LessonReadOnly } from '@/features/courses/LessonReadOnly';
import { CourseLessonsBridge } from '@/features/courses/LessonForms';
import { getCourse, getLesson, getVoice } from '@/features/courses/server';
import { listExams } from '@/features/exams/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

export default async function LessonPage({ params }: PageProps<'/[lang]/teacher/courses/[courseId]/lessons/[lessonId]'>) {
  const { lang, courseId, lessonId } = await params;
  if (!isLocale(lang)) notFound();
  const [{ courses: t, organizations, exams: x }, { course, lessons }, detail, voice, mine] = await Promise.all([getDictionary(lang), getCourse(courseId), getLesson(lessonId), getVoice(), listExams().catch(() => ({ items: [] }))]);
  if (detail.lesson.courseId !== course.id) notFound();
  // The teacher's exams on this lesson, listed after its parts in the chat.
  const exams = {
    heading: t.lessonExams,
    items: mine.items
      .filter((e) => e.lessonId === lessonId)
      .map((e) => ({ id: e.id, title: e.title, published: e.status === 'published', href: `/${lang}/teacher/exams/exam/${e.id}`, meta: [x.status[e.status], x.questionsN.replace('{n}', String(e.questions)), x.marksN.replace('{n}', String(e.totalMarks))].join(' · ') })),
  };
  if (!detail.canEdit)
    return (
      <div className="flex h-full min-w-0 flex-col p-6 lg:p-8">
        <CourseLessonsBridge lang={lang} courseId={course.id} untitled={t.untitledLesson} pickLabel={t.pickLesson} lessons={lessons.map((s) => ({ id: s.id, title: s.title }))} canEdit={false} />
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
      <LessonEditor t={t} lang={lang} courseId={course.id} courseLang={course.language} courseTitle={course.title} hasVoice={!!voice.voice} exams={exams} initial={detail} />
    </div>
  );
}
