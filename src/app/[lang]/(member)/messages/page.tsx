import Link from 'next/link';
import { notFound } from 'next/navigation';
import { EmptyState, Page, PageHeader } from '@/components/page-layout';
import { MessageButton } from '@/features/exercises/ExerciseActions';
import { getContacts, getThreads } from '@/features/exercises/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

/** Conversations, then the people the caller may message (teachers ↔ learners of their courses). */
export default async function Messages({ params }: PageProps<'/[lang]/messages'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [{ inbox: t }, threads, contacts] = await Promise.all([getDictionary(lang), getThreads(), getContacts()]);
  const date = new Intl.DateTimeFormat(lang, { dateStyle: 'medium' });
  const card = 'flex flex-col divide-y divide-line-soft rounded-2xl border border-line bg-white shadow-card dark:bg-panel';
  const groups = [
    { label: t.learners, people: contacts.learners },
    { label: t.teachers, people: contacts.teachers },
  ].filter((g) => g.people.length);
  return (
    <Page>
      <PageHeader title={t.messagesTitle}>{t.messagesIntro}</PageHeader>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        {threads.items.length ? (
          <ul className={card}>
            {threads.items.map((th) => (
              <li key={th.id}>
                <Link href={`/${lang}/messages/${th.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-field focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className={`truncate ${th.unread ? 'font-semibold' : 'font-medium'}`} dir="auto">
                      {th.other.displayName}
                    </span>
                    {th.lastMessage ? (
                      <span className="truncate text-sm text-subtle" dir="auto">
                        {th.lastMessage.mine ? t.you : ''}
                        {th.lastMessage.body}
                      </span>
                    ) : null}
                  </span>
                  <span className="text-xs text-subtle">{date.format(th.updatedAt)}</span>
                  {th.unread ? <span className="size-2 rounded-full bg-brand" aria-label={t.unread} /> : null}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title={t.noThreads} body={t.noThreadsBody} />
        )}
        <aside aria-label={t.start} className="flex flex-col gap-4">
          {groups.length ? (
            groups.map((g) => (
              <section key={g.label} className="flex flex-col gap-1.5">
                <h2 className="text-sm font-medium text-ink-muted">{g.label}</h2>
                <ul className={card}>
                  {g.people.map((p) => (
                    <li key={p.id} className="flex items-center gap-2 px-3 py-2">
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm font-medium" dir="auto">
                          {p.displayName}
                        </span>
                        <span className="truncate text-xs text-subtle" dir="auto">
                          {p.courses.join(' · ')}
                        </span>
                      </span>
                      <MessageButton t={t} lang={lang} userId={p.id} name={p.displayName} />
                    </li>
                  ))}
                </ul>
              </section>
            ))
          ) : (
            <p className="text-sm text-subtle">{t.noContacts}</p>
          )}
        </aside>
      </div>
    </Page>
  );
}
