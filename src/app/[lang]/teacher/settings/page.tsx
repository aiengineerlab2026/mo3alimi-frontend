import { notFound } from 'next/navigation';
import { SettingsPage } from '@/features/account/SettingsPage';
import { isLocale } from '@/i18n/config';

export default async function TeacherSettings({ params, searchParams }: PageProps<'/[lang]/teacher/settings'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { tab } = await searchParams;
  return <SettingsPage lang={lang} tab={typeof tab === 'string' ? tab : undefined} />;
}
