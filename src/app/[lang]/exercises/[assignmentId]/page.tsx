import { notFound } from 'next/navigation';
import { Page } from '@/components/page-layout';
import { ExerciseProgress } from '@/features/exercises/ExerciseChat';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

export default async function ExercisePage({ params }: PageProps<'/[lang]/exercises/[assignmentId]'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { exercises } = await getDictionary(lang);
  return (
    <Page>
      <ExerciseProgress t={exercises} />
    </Page>
  );
}
