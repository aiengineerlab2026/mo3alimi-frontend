import { notFound, redirect } from 'next/navigation';
import { RegisterForm } from '@/features/auth/AuthForms';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { getUser, homeFor } from '@/lib/session';

export default async function Page({ params }: PageProps<'/[lang]/register'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const user = await getUser();
  if (user) redirect(user.mustChangePassword ? `/${lang}/change-password` : homeFor(lang, user.role));
  const { auth } = await getDictionary(lang);
  return <RegisterForm t={auth} lang={lang} />;
}
