import { notFound } from 'next/navigation';
import { ExerciseChat } from '@/features/exercises/ExerciseChat';
import { RoleLayout } from '@/features/shell/RoleLayout';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

export const metadata = { robots: { index: false } };

/** A learner's exercise: the exercise chat in the chat panel, progress in the main panel. The backend checks ownership. */
export default async function Layout({ children, params }: LayoutProps<'/[lang]/exercises/[assignmentId]'>) {
  const { lang, assignmentId } = await params;
  if (!isLocale(lang)) notFound();
  const { exercises, chat } = await getDictionary(lang);
  return (
    <RoleLayout lang={lang} role="any" chat={<ExerciseChat key={assignmentId} t={exercises} chat={chat} lang={lang} assignmentId={assignmentId} />}>
      {children}
    </RoleLayout>
  );
}
