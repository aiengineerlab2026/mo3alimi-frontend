import { notFound } from 'next/navigation';
import { PromptsPage } from '@/features/prompts/PromptsPage';
import { isLocale } from '@/i18n/config';

export default async function AdminPrompts({ params }: PageProps<'/[lang]/admin/prompts'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <PromptsPage lang={lang} />;
}
