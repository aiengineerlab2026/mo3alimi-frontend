import { notFound } from 'next/navigation';
import { Page } from '@/components/page-layout';
import { AssessmentEditor } from '@/features/courses/Assessments';
import { getAssessment } from '@/features/courses/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

export default async function AssessmentPage({ params }: PageProps<'/[lang]/teacher/courses/[courseId]/assessments/[assessmentId]'>) {
  const { lang, courseId, assessmentId } = await params;
  if (!isLocale(lang)) notFound();
  const [{ courses: t }, detail] = await Promise.all([getDictionary(lang), getAssessment(assessmentId)]);
  if (detail.assessment.courseId !== courseId) notFound();
  return (
    <Page>
      <AssessmentEditor key={detail.assessment.id} t={t} backHref={`/${lang}/teacher/courses/${courseId}/sections/${detail.assessment.sectionId}`} initial={detail} />
    </Page>
  );
}
