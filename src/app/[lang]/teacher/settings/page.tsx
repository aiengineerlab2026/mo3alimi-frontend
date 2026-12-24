import { notFound } from 'next/navigation';
import { SettingsPage } from '@/features/account/SettingsPage';
import { isLocale } from '@/i18n/config';

export default async function TeacherSettings({ params }: PageProps<'/[lang]/teacher/settings'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <SettingsPage lang={lang} />;
}
