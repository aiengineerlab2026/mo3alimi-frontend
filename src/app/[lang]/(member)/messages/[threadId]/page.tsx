import { notFound } from 'next/navigation';
import { Page, PageHeader } from '@/components/page-layout';
import { MessagesShell } from '@/features/exercises/MessagesShell';
import { MessageThread } from '@/features/exercises/MessageThread';
import { getContacts, getConversation, getThreads } from '@/features/exercises/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

export default async function Thread({ params }: PageProps<'/[lang]/messages/[threadId]'>) {
  const { lang, threadId } = await params;
  if (!isLocale(lang)) notFound();
  const [{ inbox: t }, convo, threads, contacts] = await Promise.all([getDictionary(lang), getConversation(threadId), getThreads(), getContacts()]);
  const other = [...contacts.learners, ...contacts.teachers].find((c) => c.id === convo.thread.other.id);
  return (
    <Page>
      <PageHeader title={t.messagesTitle}>{t.messagesIntroShort}</PageHeader>
      <MessagesShell t={t} lang={lang} threads={threads} contacts={contacts} activeId={threadId}>
        <MessageThread key={threadId} t={t} lang={lang} initial={convo} subtitle={other?.courses.join(' · ') ?? ''} />
      </MessagesShell>
    </Page>
  );
}
