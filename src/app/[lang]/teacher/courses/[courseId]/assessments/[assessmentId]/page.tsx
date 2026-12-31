import { notFound } from 'next/navigation';
import { Page } from '@/components/page-layout';
import { AssessmentEditor } from '@/features/courses/Assessments';
import { madeWithLesson, examStage } from '@/features/courses/generation-progress';
import { LessonTabs } from '@/features/courses/LessonTabs';
import { getAssessment, getCourse, listCourseAssessments } from '@/features/courses/server';
import { CourseSaveBar } from '@/features/courses/CourseSaveBar';
import { RememberExamTab } from '@/features/courses/exam-tab-memory';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

/** A lesson's assessment, under the lesson's Parts | Exam tabs (Exam is where assessments are listed). */
export default async function AssessmentPage({ params }: PageProps<'/[lang]/teacher/courses/[courseId]/assessments/[assessmentId]'>) {
  const { lang, courseId, assessmentId } = await params;
  if (!isLocale(lang)) notFound();
  const [{ courses: t }, detail, { course, lessons }, assessed] = await Promise.all([getDictionary(lang), getAssessment(assessmentId), getCourse(courseId), listCourseAssessments(courseId).catch(() => ({ items: [] }))]);
  if (detail.assessment.courseId !== courseId) notFound();
  return (
    <Page>
      <CourseSaveBar t={t} courseId={course.id} status={course.status} unsaved={lessons.filter((s) => s.status === 'review').length} unpublishedExams={assessed.items.filter((a) => a.status === 'draft' && a.questionCount > 0).length} />
      <RememberExamTab lessonId={detail.assessment.lessonId} href={`/${lang}/teacher/courses/${courseId}/assessments/${assessmentId}`} />
      <LessonTabs t={t} base={`/${lang}/teacher/courses/${courseId}/lessons/${detail.assessment.lessonId}`} active="exam" busy={{ parts: null, exam: detail.assessment.status === 'generating' ? examStage(new Date(detail.assessment.updatedAt).getTime(), madeWithLesson(lessons.find((l) => l.id === detail.assessment.lessonId)?.status)) : null }} />
      <AssessmentEditor key={detail.assessment.id} t={t} initial={detail} />
    </Page>
  );
}
