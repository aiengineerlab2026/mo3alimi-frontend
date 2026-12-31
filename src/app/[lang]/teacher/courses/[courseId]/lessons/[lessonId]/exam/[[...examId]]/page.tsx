import { Eye, Plus } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { buttonVariants } from '@/components/ui/button';
import { LessonTabs } from '@/features/courses/LessonTabs';
import { getCourse, getLesson } from '@/features/courses/server';
import { ExamControls, ExamQuestions, MarksSplit } from '@/features/exams/ExamActions';
import { getExam, getExamOptions, listExams } from '@/features/exams/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

/**
 * A lesson's Exam tab: its exams as chips, the open one's questions (edited here, built in the chat beside it).
 * The backend scopes every read; a foreign exam id 404s there, and one of another lesson 404s here.
 */
export default async function LessonExamPage({ params }: PageProps<'/[lang]/teacher/courses/[courseId]/lessons/[lessonId]/exam/[[...examId]]'>) {
  const { lang, courseId, lessonId, examId: rest } = await params;
  if (!isLocale(lang) || (rest?.length ?? 0) > 1) notFound();
  const examId = rest?.[0];
  const [{ courses: t, exams: x }, { course }, detail, mine, exam, options] = await Promise.all([getDictionary(lang), getCourse(courseId), getLesson(lessonId), listExams().catch(() => ({ items: [] })), examId ? getExam(examId) : null, getExamOptions()]);
  if (detail.lesson.courseId !== course.id || !detail.canEdit) notFound();
  if (exam && exam.lesson?.id !== lessonId) notFound();
  const base = `/${lang}/teacher/courses/${course.id}/lessons/${lessonId}`;
  const items = mine.items.filter((e) => e.lessonId === lessonId);
  const lessons = options.courses.find((c) => c.id === course.id)?.lessons ?? [];
  const chip = (on: boolean) => `inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] ${on ? 'border-brand bg-brand/10 text-brand' : 'border-line bg-white hover:bg-field dark:bg-panel'}`;

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col p-6 lg:p-8">
      <LessonTabs t={t} base={base} active="exam" counts={{ parts: (detail.draft?.parts ?? detail.parts).length, questions: items.reduce((n, e) => n + e.questions, 0) }} />
      <ul className="mb-3 flex flex-none flex-wrap gap-1.5">
        {items.map((e) => (
          <li key={e.id}>
            <Link href={`${base}/exam/${e.id}`} aria-current={e.id === examId ? 'page' : undefined} className={chip(e.id === examId)} dir="auto">
              {e.title} · {x.status[e.status]}
            </Link>
          </li>
        ))}
        <li>
          <Link href={`${base}/exam`} aria-current={examId ? undefined : 'page'} className={chip(!examId)}>
            <Plus className="size-3.5" aria-hidden="true" />
            {t.examTab.newExam}
          </Link>
        </li>
      </ul>
      {exam ? (
        <>
          <header className="flex flex-none flex-col gap-2.5">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-[22px] font-bold tracking-tight break-words" dir="auto">
                {exam.title}
              </h1>
              <span className={`rounded-md px-2 py-0.5 text-[11.5px] font-medium ${exam.status === 'published' ? 'bg-success-soft text-success' : 'bg-field text-ink-muted'}`}>{x.status[exam.status]}</span>
              <div className="ms-auto flex items-center gap-2">
                {exam.questions.length ? (
                  <Link href={`/${lang}/teacher/exams/exam/${exam.id}/preview`} className={buttonVariants({ variant: 'outline', size: 'sm', className: 'rounded-full' })}>
                    <Eye className="size-4" aria-hidden="true" />
                    {t.examTab.preview}
                  </Link>
                ) : null}
                <ExamControls t={x} lang={lang} exam={exam} afterDelete={`${base}/exam`} />
              </div>
            </div>
            <MarksSplit t={x} exam={exam} />
            {exam.generating ? <p className="text-sm text-violet">{x.generating}</p> : null}
          </header>
          <section className="mt-3 min-h-0 flex-1 overflow-y-auto" aria-label={x.questions}>
            <ExamQuestions t={x} exam={exam} lessons={lessons} />
          </section>
        </>
      ) : (
        <p className="max-w-prose text-sm text-subtle">{t.examTab.pick}</p>
      )}
    </div>
  );
}
