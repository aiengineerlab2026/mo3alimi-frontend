import { notFound } from 'next/navigation';
import { SettingsPage } from '@/features/account/SettingsPage';
import { isLocale } from '@/i18n/config';

export default async function AdminSettings({ params }: PageProps<'/[lang]/admin/settings'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <SettingsPage lang={lang} />;
}
