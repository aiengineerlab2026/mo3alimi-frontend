import 'server-only';
import { Award, Compass } from 'lucide-react';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import type { Dictionary } from '@/i18n/get-dictionary';
import { InviteActions, ProfileToggle } from './CommunityActions';
import { CourseCardGrid, ProgressBar } from './CommunityViews';
import { getMyInvites, getMyLearning } from './server';

/** Invitations to accept, then the courses the caller joined with their progress. */
export async function MyLearning({ t, lang }: { t: Dictionary['community']; lang: string }) {
  const [learning, invites] = await Promise.all([getMyLearning(), getMyInvites()]);
  return (
    <div className="flex flex-col gap-6">
      {invites.items.length ? (
        <section aria-labelledby="invites-h" className="flex flex-col gap-2">
          <h2 id="invites-h" className="font-semibold">
            {t.invites}
          </h2>
          <ul className="flex flex-col divide-y divide-line-soft rounded-2xl border border-line bg-white shadow-card dark:bg-panel">
            {invites.items.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="flex min-w-0 flex-1 flex-col">
                  <Link href={`/${lang}/explore/${i.course.id}`} className="truncate font-medium hover:underline" dir="auto">
                    {i.course.title}
                  </Link>
                  <span className="truncate text-sm text-subtle">{t.by.replace('{name}', i.course.owner.displayName)}</span>
                </div>
                <InviteActions t={t} lang={lang} courseId={i.course.id} inviteId={i.id} />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {learning.items.length ? (
        <CourseCardGrid
          t={t}
          lang={lang}
          courses={learning.items}
          footer={(c) => {
            const item = learning.items.find((x) => x.id === c.id);
            return item ? (
              <div className="flex flex-col gap-2.5">
                <ProgressBar t={t} progress={item.progress} />
                {item.progress.status === 'finished' && item.certificate ? (
                  <Link href={`/${lang}/certificate/${item.id}`} className={buttonVariants({ variant: 'outline', size: 'sm', className: 'self-start rounded-full' })}>
                    <Award aria-hidden="true" />
                    {t.certificate.view}
                  </Link>
                ) : null}
                <ProfileToggle t={t} courseId={item.id} own={false} value={item.profileVisible} />
              </div>
            ) : null;
          }}
        />
      ) : (
        <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-line bg-field p-8">
          <p className="font-medium">{t.noLearning}</p>
          <p className="text-sm text-subtle">{t.noLearningBody}</p>
          <Link href={`/${lang}/explore`} className={buttonVariants({ className: 'rounded-xl' })}>
            <Compass aria-hidden="true" />
            {t.browse}
          </Link>
        </div>
      )}
    </div>
  );
}
