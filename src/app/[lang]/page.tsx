import { notFound, redirect } from 'next/navigation';
import { PublicHome } from '@/features/public/PublicHome';
import { isLocale } from '@/i18n/config';
import { getUser, homeFor } from '@/lib/session';

export default async function Landing({ params }: PageProps<'/[lang]'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const user = await getUser().catch(() => null); // backend down: still show the public home
  if (user) redirect(user.mustChangePassword ? `/${lang}/change-password` : homeFor(lang, user.role));
  return <PublicHome lang={lang} />;
}
