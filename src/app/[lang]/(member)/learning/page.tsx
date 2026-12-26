import { notFound } from 'next/navigation';
import { Page, PageHeader } from '@/components/page-layout';
import { MyLearning } from '@/features/courses/MyLearning';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

export default async function Learning({ params }: PageProps<'/[lang]/learning'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { community: t } = await getDictionary(lang);
  return (
    <Page>
      <PageHeader title={t.learningTitle}>{t.learningIntro}</PageHeader>
      <MyLearning t={t} lang={lang} />
    </Page>
  );
}
