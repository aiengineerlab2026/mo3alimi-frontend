import { cn } from 'cn';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { notFound } from 'next/navigation';
import { EmptyState, Page, PageHeader } from '@/components/page-layout';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { getUser } from '@/lib/session';

export default async function TeacherHome({ params }: PageProps<'/[lang]/teacher'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [{ workspace: t }, user] = await Promise.all([getDictionary(lang), getUser()]);
  return (
    <Page>
      <PageHeader title={t.teacherWelcome.replace('{name}', user?.displayName ?? '')}>{t.teacherIntro}</PageHeader>
      <EmptyState title={t.noCourses} body={t.noCoursesBody} />
      <h2 className="mt-8 mb-3 text-sm font-medium text-subtle">{t.quickStart}</h2>
      <div className="flex flex-wrap gap-2">
        {[t.q1, t.q2, t.q3].map((q) => (
          <Link key={q} href={`?c=new&q=${encodeURIComponent(q)}`} className={cn(buttonVariants({ variant: 'outline' }), 'h-auto rounded-full px-3 py-1.5 font-normal whitespace-normal text-ink-muted hover:border-brand-line hover:bg-brand-soft')}>
            {q}
          </Link>
        ))}
      </div>
    </Page>
  );
}
