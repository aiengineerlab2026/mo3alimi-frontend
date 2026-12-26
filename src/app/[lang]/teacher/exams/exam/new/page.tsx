import { notFound } from 'next/navigation';
import { Page, PageHeader } from '@/components/page-layout';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

/** The exam is built in the chat panel (TeacherAssistant → ExamBuilderChat); this panel only explains it. */
export default async function NewExam({ params }: PageProps<'/[lang]/teacher/exams/exam/new'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { exams: t } = await getDictionary(lang);
  return (
    <Page>
      <PageHeader title={t.create}>{t.newIntro}</PageHeader>
    </Page>
  );
}
