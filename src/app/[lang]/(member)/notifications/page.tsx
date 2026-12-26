import { BookOpen, ClipboardList, GraduationCap, MessageSquare, Building2, Users } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { EmptyState, Page, PageHeader } from '@/components/page-layout';
import { MarkRead } from '@/features/exercises/ExerciseActions';
import { notificationHref } from '@/features/exercises/schemas';
import { getNotifications } from '@/features/exercises/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

const ICONS = { exercise_assigned: ClipboardList, course_invite: BookOpen, message: MessageSquare, organization_invite: Building2, course_assigned: GraduationCap, class_invite: Users, exam_published: ClipboardList };

export default async function Notifications({ params }: PageProps<'/[lang]/notifications'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [{ inbox: t }, list] = await Promise.all([getDictionary(lang), getNotifications()]);
  const date = new Intl.DateTimeFormat(lang, { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <Page>
      <PageHeader title={t.notificationsTitle} />
      {list.unread ? (
        <div className="mb-4">
          <MarkRead t={t} />
        </div>
      ) : null}
      {list.items.length ? (
        <ul className="flex flex-col divide-y divide-line-soft rounded-2xl border border-line bg-white shadow-card dark:bg-panel">
          {list.items.map((n) => {
            const Ico = ICONS[n.kind];
            return (
              <li key={n.id}>
                <Link href={notificationHref(lang, n)} className="flex items-center gap-3 px-4 py-3 hover:bg-field focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
                  <span className="flex size-9 flex-none items-center justify-center rounded-xl bg-brand-soft text-brand">
                    <Ico className="size-4" aria-hidden="true" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className={`truncate ${n.read ? '' : 'font-semibold'}`} dir="auto">
                      {t.kinds[n.kind].replace('{text}', n.text)}
                    </span>
                    <span className="text-xs text-subtle">{date.format(n.createdAt)}</span>
                  </span>
                  {n.read ? null : <span className="size-2 flex-none rounded-full bg-brand" aria-label={t.unread} />}
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState title={t.notificationsEmpty} body={t.notificationsEmptyBody} />
      )}
    </Page>
  );
}
