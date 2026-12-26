import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Page, PageHeader } from '@/components/page-layout';
import { MessageThread } from '@/features/exercises/MessageThread';
import { getConversation } from '@/features/exercises/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

export default async function Thread({ params }: PageProps<'/[lang]/messages/[threadId]'>) {
  const { lang, threadId } = await params;
  if (!isLocale(lang)) notFound();
  const [{ inbox: t }, convo] = await Promise.all([getDictionary(lang), getConversation(threadId)]);
  return (
    <Page>
      <Link href={`/${lang}/messages`} className="mb-3 inline-flex items-center gap-1.5 text-sm text-subtle hover:underline">
        <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden="true" />
        {t.back}
      </Link>
      <PageHeader title={convo.thread.other.displayName} />
      <MessageThread key={threadId} t={t} lang={lang} initial={convo} />
    </Page>
  );
}
