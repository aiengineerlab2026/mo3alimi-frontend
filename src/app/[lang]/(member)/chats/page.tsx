import { notFound } from 'next/navigation';
import { PageHeader } from '@/components/page-layout';
import { ChatHistoryPage } from '@/features/chat/ChatHistory';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

/** AI chat history: every past chat with the assistant; opening one loads it into the chat panel. */
export default async function Chats({ params }: PageProps<'/[lang]/chats'>) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { nav: t } = await getDictionary(lang);
  return (
    <div className="flex h-full min-w-0 flex-col p-6 lg:p-8">
      <PageHeader title={t.chatHistory}>{t.chatHistoryIntro}</PageHeader>
      <ChatHistoryPage t={t} lang={lang} empty={t.noChats} emptyBody={t.noChatsBody} />
    </div>
  );
}
