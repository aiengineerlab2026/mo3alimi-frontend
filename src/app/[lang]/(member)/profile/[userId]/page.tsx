import { notFound, redirect } from 'next/navigation';
import { Page } from '@/components/page-layout';
import { ProfileEditor, ProfileToggle } from '@/features/courses/CommunityActions';
import { Badge, CourseCardGrid } from '@/features/courses/CommunityViews';
import { getProfile } from '@/features/courses/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';
import { getUser } from '@/lib/session';

/** A user's profile: who they are and the courses they chose to show. `me` is the caller's own (editable) profile. */
export default async function ProfilePage({ params }: PageProps<'/[lang]/profile/[userId]'>) {
  const { lang, userId } = await params;
  if (!isLocale(lang)) notFound();
  if (userId === 'me') {
    const me = await getUser();
    if (!me) redirect(`/${lang}/login`);
    redirect(`/${lang}/profile/${me.id}`);
  }
  const [{ community: t }, p] = await Promise.all([getDictionary(lang), getProfile(userId)]);
  const since = new Intl.DateTimeFormat(lang, { year: 'numeric', month: 'long' }).format(p.createdAt);
  const list = (title: string, courses: typeof p.teaches, own: boolean) =>
    courses.length || p.own ? (
      <section className="flex flex-col gap-3" aria-label={title}>
        <h2 className="font-semibold">{title}</h2>
        <CourseCardGrid
          t={t}
          lang={lang}
          courses={courses}
          empty={{ title: t.noCourses, body: '' }}
          badge={(c) => (c.visibility === 'private' ? Badge.private(t) : null)}
          footer={p.own ? (c) => <ProfileToggle t={t} courseId={c.id} own={own} value={courses.find((x) => x.id === c.id)?.profileVisible ?? false} /> : undefined}
        />
      </section>
    ) : null;
  return (
    <Page>
      <div className="flex max-w-5xl flex-col gap-6">
        <header className="flex items-center gap-4 rounded-[18px] border border-line bg-white p-5 shadow-card dark:bg-panel">
          <span className="flex size-16 flex-none items-center justify-center rounded-full bg-brand-soft text-2xl font-semibold text-brand" aria-hidden="true">
            {p.displayName.trim().charAt(0).toUpperCase() || '?'}
          </span>
          <div className="flex min-w-0 flex-col gap-0.5">
            <h1 className="text-2xl font-semibold tracking-tight break-words" dir="auto">
              {p.displayName}
            </h1>
            {p.headline ? (
              <p className="text-[15px] break-words" dir="auto">
                {p.headline}
              </p>
            ) : null}
            <p className="text-sm text-subtle">
              {t.roles[p.role]} · {t.memberSince.replace('{d}', since)}
            </p>
          </div>
        </header>
        {p.bio && !p.own ? (
          <section className="rounded-[18px] border border-line bg-white p-5 shadow-card dark:bg-panel" aria-label={t.bio}>
            <h2 className="mb-1 font-semibold">{t.bio}</h2>
            <p className="whitespace-pre-line break-words" dir="auto">
              {p.bio}
            </p>
          </section>
        ) : null}
        {p.own ? <ProfileEditor t={t} profile={p} /> : null}
        {p.role !== 'student' ? list(t.teaches, p.teaches, true) : null}
        {list(t.learns, p.learns, false)}
      </div>
    </Page>
  );
}
