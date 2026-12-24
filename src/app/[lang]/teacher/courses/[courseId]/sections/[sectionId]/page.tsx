import { notFound } from 'next/navigation';
import { SectionEditor } from '@/features/courses/SectionEditor';
import { getCourse, getSection, getVoice } from '@/features/courses/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

export default async function SectionPage({ params }: PageProps<'/[lang]/teacher/courses/[courseId]/sections/[sectionId]'>) {
  const { lang, courseId, sectionId } = await params;
  if (!isLocale(lang)) notFound();
  const [{ courses: t }, { course }, detail, voice] = await Promise.all([getDictionary(lang), getCourse(courseId), getSection(sectionId), getVoice()]);
  if (detail.section.courseId !== course.id) notFound();
  return (
    // Parts live in the chat; the workspace shows status (generating, failed) or the placeholder.
    <div className="flex h-full min-w-0 flex-col p-6 lg:p-8">
      <SectionEditor t={t} lang={lang} courseId={course.id} courseLang={course.language} courseTitle={course.title} hasVoice={!!voice.voice} initial={detail} />
    </div>
  );
}
