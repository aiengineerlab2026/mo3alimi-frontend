import { notFound } from 'next/navigation';
import { RoleLayout } from '@/features/shell/RoleLayout';
import { isLocale } from '@/i18n/config';

export const metadata = { robots: { index: false } };

export default async function Layout({ children, params }: LayoutProps<'/[lang]/teacher'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return (
    <RoleLayout lang={lang} role="teacher">
      {children}
    </RoleLayout>
  );
}
