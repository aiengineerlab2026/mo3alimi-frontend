import { notFound, redirect } from 'next/navigation';
import { ChangePasswordForm } from '@/features/auth/AuthForms';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { getUser } from '@/lib/session';

export default async function Page({ params }: PageProps<'/[lang]/change-password'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  if (!(await getUser())) redirect(`/${lang}/login`);
  const { auth } = await getDictionary(lang);
  return <ChangePasswordForm t={auth} lang={lang} />;
}
