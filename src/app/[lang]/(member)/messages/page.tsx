import { MessagesSquare } from 'lucide-react';
import { notFound, redirect } from 'next/navigation';
import { Page, PageHeader } from '@/components/page-layout';
import { MessagesShell } from '@/features/exercises/MessagesShell';
import { getContacts, getThreads } from '@/features/exercises/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

/** Messages: opens the latest conversation; with none yet, the people you may message sit on top to start one. */
export default async function Messages({ params }: PageProps<'/[lang]/messages'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [{ inbox: t }, threads, contacts] = await Promise.all([getDictionary(lang), getThreads(), getContacts()]);
  const latest = threads.items[0];
  if (latest) redirect(`/${lang}/messages/${latest.id}`);
  const anyone = contacts.learners.length + contacts.teachers.length > 0;
  return (
    <Page>
      <PageHeader title={t.messagesTitle}>{t.messagesIntro}</PageHeader>
      <MessagesShell t={t} lang={lang} threads={threads} contacts={contacts} activeId={null}>
        <div className="m3-chat-wallpaper flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
          <MessagesSquare className="size-8 text-[#54656F]" aria-hidden="true" />
          <p className="font-medium">{t.noThreads}</p>
          <p className="max-w-prose text-sm text-subtle">{anyone ? t.pickSomeone : t.noContacts}</p>
        </div>
      </MessagesShell>
    </Page>
  );
}
