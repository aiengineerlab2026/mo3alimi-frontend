import { ChevronRight, ClipboardCheck, Eye, Loader2, Plus } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { buttonVariants } from '@/components/ui/button';
import { ExamControls, ExamQuestions, MarksSplit } from '@/features/exams/ExamActions';
import { getExam, getExamOptions, listExams } from '@/features/exams/server';
import type { Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { AssessmentEditor } from './Assessments';
import { CourseSaveBar } from './CourseSaveBar';
import { RememberExamTab } from './exam-tab-memory';
import { LessonEditor } from './LessonEditor';
import { LessonReadOnly } from './LessonReadOnly';
import { LessonTabs, tabsBusy } from './LessonTabs';
import { LessonTabPanel } from './LessonTabsNav';
import { progressSig } from './generation-progress';
import { getAssessment, getCourse, getLesson, getVoice, listCourseAssessments } from './server';

/**
 * A lesson's Parts and Exam tabs on one page: both routes (the lesson, and /exam[/:id | /new]) render this, with both
 * panels loaded, and the tabs switch them in memory. Exam chips (another exam) still navigate.
 * The backend scopes every read; a foreign exam id 404s there, and one of another lesson 404s here.
 */
export async function LessonWorkspace({ lang, courseId, lessonId, tab, examParam }: { lang: Locale; courseId: string; lessonId: string; tab: 'parts' | 'exam'; examParam?: string }) {
  // No exam id: the lesson's first exam opens right away. `new`: the blank "describe the exam" view.
  const isNew = examParam === 'new';
  const examId = isNew ? undefined : examParam;
  const [{ courses: t, exams: x, organizations }, { course, lessons: courseLessons }, detail, voice, mine, picked, options, assessed] = await Promise.all([
    getDictionary(lang),
    getCourse(courseId),
    getLesson(lessonId),
    getVoice(),
    listExams().catch(() => ({ items: [] })),
    examId ? getExam(examId) : null,
    getExamOptions().catch(() => ({ courses: [] })), // read-only viewers may not have exams
    listCourseAssessments(courseId).catch(() => ({ items: [] })),
  ]);
  if (detail.lesson.courseId !== course.id) notFound();
  if (!detail.canEdit && tab === 'exam') notFound();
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
  if (picked && picked.lesson?.id !== lessonId) notFound();
  const base = `/${lang}/teacher/courses/${course.id}/lessons/${lessonId}`;
  const items = mine.items.filter((e) => e.lessonId === lessonId);
  // Assessments made from the lesson (with it, or its /Assessment action) are listed with its exams.
  const assessments = assessed.items.filter((a) => a.lessonId === lessonId);
  const lessons = options.courses.find((c) => c.id === course.id)?.lessons ?? [];
  // Default: the exam written with the lesson (its assessment), else its first chat-built exam.
  const auto = !examId && !isNew;
  const shownAssessment = auto && assessments[0] ? await getAssessment(assessments[0].id) : null;
  const exam = picked ?? (auto && !shownAssessment && items[0] ? await getExam(items[0].id) : null);
  const examHref = examId ? `${base}/exam/${examId}` : isNew ? `${base}/exam/new` : `${base}/exam`;
  const chip = (on: boolean) => `inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] ${on ? 'border-brand bg-brand/10 text-brand' : 'border-line bg-white hover:bg-field dark:bg-panel'}`;

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col p-6 lg:p-8">
      {/* Save and publish the course from either tab. */}
      <CourseSaveBar t={t} courseId={course.id} status={course.status} unsaved={courseLessons.filter((s) => s.status === 'review').length} unpublishedExams={assessed.items.filter((a) => a.status === 'draft' && a.questionCount > 0).length} />
      <RememberExamTab lessonId={lessonId} href={examHref} />
      <LessonTabs t={t} base={base} active={tab} examHref={examHref} sig={progressSig(detail.lesson, assessed.items, lessonId)} busy={tabsBusy(detail.lesson, assessed.items, lessonId)} counts={{ parts: (detail.draft?.parts ?? detail.parts).length, questions: items.reduce((n, e) => n + e.questions, 0) + assessments.reduce((n, a) => n + a.questionCount, 0) }} />
      {/* Parts live in the chat; this panel shows status (generating, failed) or the placeholder. */}
      <LessonTabPanel base={base} tab="parts" initial={tab}>
        <LessonEditor t={t} lang={lang} courseId={course.id} courseLang={course.language} courseTitle={course.title} hasVoice={!!voice.voice} initial={detail} />
      </LessonTabPanel>
      <LessonTabPanel base={base} tab="exam" initial={tab}>
        <ul className="mb-3 flex flex-none flex-wrap gap-1.5">
          {items.map((e) => (
            <li key={e.id}>
              <Link href={`${base}/exam/${e.id}`} aria-current={e.id === exam?.id ? 'page' : undefined} className={chip(e.id === exam?.id)} dir="auto">
                {e.title} · {x.status[e.status]}
              </Link>
            </li>
          ))}
          {assessments.map((a) => (
            <li key={a.id}>
              <Link href={`/${lang}/teacher/courses/${course.id}/assessments/${a.id}`} aria-current={a.id === shownAssessment?.assessment.id ? 'page' : undefined} className={chip(a.id === shownAssessment?.assessment.id)} dir="auto">
                {a.status === 'generating' ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> : <ClipboardCheck className="size-3.5" aria-hidden="true" />}
                {a.title} · {t.assess.status[a.status]}
              </Link>
            </li>
          ))}
          <li>
            <Link href={`${base}/exam/new`} aria-current={isNew || (!exam && !shownAssessment) ? 'page' : undefined} className={chip(isNew || (!exam && !shownAssessment))}>
              <Plus className="size-3.5" aria-hidden="true" />
              {t.examTab.newExam}
            </Link>
          </li>
        </ul>
        {shownAssessment ? (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <AssessmentEditor key={shownAssessment.assessment.id} t={t} initial={shownAssessment} />
          </div>
        ) : exam ? (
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
      </LessonTabPanel>
    </div>
  );
}
