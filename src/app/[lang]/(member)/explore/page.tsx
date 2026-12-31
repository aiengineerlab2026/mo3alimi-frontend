import { Plus } from 'lucide-react';
import Link from 'next/link';
import { cn } from 'cn';
import { buttonVariants } from '@/components/ui/button';
import { notFound } from 'next/navigation';
import { Page, PageHeader } from '@/components/page-layout';
import { Badge, CourseCardGrid } from '@/features/courses/CommunityViews';
import { getCatalog } from '@/features/courses/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { getUser } from '@/lib/session';

export default async function Explore({ params, searchParams }: PageProps<'/[lang]/explore'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const sp = await searchParams;
  const user = await getUser();
  // Organizations explore only the library: the admin's published courses, to clone. The backend hides it from everyone else.
  const library = user?.role === 'organization';
  const cursor = typeof sp.cursor === 'string' ? sp.cursor : undefined;
  const [{ community: t, courses: { newCourse } }, catalog] = await Promise.all([getDictionary(lang), getCatalog({ cursor, templates: library })]);
  return (
    <Page>
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <PageHeader title={t.exploreTitle}>{library ? t.libraryIntro : t.exploreIntro}</PageHeader>
        </div>
        {/* Course creators only (UX; the backend authorizes creating). */}
        {user && user.role !== 'student' ? (
          <Link href={`/${lang}/teacher/courses/new`} className={cn(buttonVariants(), 'h-11 rounded-xl px-4')}>
            <Plus aria-hidden="true" />
            {newCourse}
          </Link>
        ) : null}
      </div>
      <CourseCardGrid
        t={t}
        lang={lang}
        courses={catalog.items}
        empty={library ? { title: t.libraryEmpty, body: t.libraryEmptyBody } : { title: t.empty, body: t.emptyBody }}
        badge={(c) => {
          const item = catalog.items.find((x) => x.id === c.id);
          return item?.isOwner ? Badge.yours(t) : item?.joined ? Badge.joined(t) : c.owner.role === 'admin' ? Badge.library(t) : null;
        }}
      />
      {catalog.nextCursor ? (
        <Link href={`/${lang}/explore?${new URLSearchParams({ ...(library ? { library: '1' } : {}), cursor: catalog.nextCursor }).toString()}`} className="mt-5 inline-block text-sm font-medium text-brand hover:underline">
          {t.next}
        </Link>
      ) : null}
    </Page>
  );
}
