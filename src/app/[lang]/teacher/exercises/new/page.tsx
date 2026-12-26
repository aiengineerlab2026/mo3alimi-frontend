import { notFound } from 'next/navigation';
import { Page, PageHeader } from '@/components/page-layout';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

/** The exercise is created in the chat panel (TeacherAssistant); this panel only explains it. */
export default async function NewExercise({ params }: PageProps<'/[lang]/teacher/exercises/new'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { exercises: t } = await getDictionary(lang);
  return (
    <Page>
      <PageHeader title={t.create}>{t.newIntro}</PageHeader>
    </Page>
  );
}
