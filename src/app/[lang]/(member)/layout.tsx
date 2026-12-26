import { notFound } from 'next/navigation';
import { RoleLayout } from '@/features/shell/RoleLayout';
import { isLocale } from '@/i18n/config';

export const metadata = { robots: { index: false } };

/** Pages every signed-in user shares: Explore, course pages, My learning, profiles. */
export default async function Layout({ children, params }: LayoutProps<'/[lang]'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <RoleLayout lang={lang} role="any">
      {children}
    </RoleLayout>
  );
}
