import { BookOpen, ChevronRight, ClipboardList, Plus } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cn } from 'cn';
import { Page } from '@/components/page-layout';
import { buttonVariants } from '@/components/ui/button';
import { CourseCards } from '@/features/courses/CourseCards';
import { listCourses } from '@/features/courses/server';
import { OrganizationInviteBanner } from '@/features/organizations/OrganizationActions';
import { getMyOrganizations } from '@/features/organizations/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { getUser } from '@/lib/session';

export default async function TeacherHome({ params }: PageProps<'/[lang]/teacher'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [d, user, list] = await Promise.all([getDictionary(lang), getUser(), listCourses(6)]);
  const t = d.courses;
  // Organization invitations are teacher-only (organization and admin accounts also use this area).
  const organizations = user?.role === 'teacher' ? await getMyOrganizations() : null;
  const newHref = `/${lang}/teacher/courses/new`;
  return (
    <Page>
      {organizations ? <OrganizationInviteBanner t={d.organizations} initial={organizations} /> : null}
      {/* Welcome hero: deep blue card with the two primary create actions. */}
      <section className="relative mb-6 flex flex-col gap-3.5 overflow-hidden rounded-[22px] bg-hero px-7 py-6 text-white shadow-hero">
        <span aria-hidden="true" className="absolute -end-12 -top-16 size-64 rounded-full bg-brand opacity-60" />
        <BookOpen aria-hidden="true" className="absolute end-8 top-5 size-16 opacity-25" />
        <span className="relative text-sm text-white/75">{d.workspace.welcomeBack}</span>
        <h1 className="relative text-[28px] font-semibold break-words">{user?.displayName}</h1>
        <div className="relative flex flex-wrap gap-2.5">
          <Link href={newHref} className="flex h-[42px] items-center gap-2 rounded-xl bg-amber px-4 text-[15px] font-medium text-ink hover:bg-amber/90 focus-visible:ring-3 focus-visible:ring-white/60 focus-visible:outline-none">
            <Plus className="size-4" aria-hidden="true" />
            {t.createCourse}
          </Link>
          <Link href={`/${lang}/teacher/exams`} className="flex h-[42px] items-center gap-2 rounded-xl bg-white/15 px-4 text-[15px] hover:bg-white/20 focus-visible:ring-3 focus-visible:ring-white/60 focus-visible:outline-none">
            <ClipboardList className="size-4" aria-hidden="true" />
            {t.createExam}
          </Link>
        </div>
      </section>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">{t.myCourses}</h2>
        {list.items.length ? (
          <Link href={`/${lang}/teacher/courses`} className={cn(buttonVariants({ variant: 'link' }), 'text-brand')}>
            {t.seeAll}
            <ChevronRight className="size-4 rtl:-scale-x-100" aria-hidden="true" />
          </Link>
        ) : null}
      </div>
      <CourseCards t={t} lang={lang} courses={list.items} newCourse={{ href: newHref, label: t.newCourse }} />
    </Page>
  );
}
