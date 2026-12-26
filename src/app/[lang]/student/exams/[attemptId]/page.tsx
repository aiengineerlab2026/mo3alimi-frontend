import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ExamPaper } from '@/features/exams/ExamPaper';
import { getAttempt } from '@/features/exams/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

/** One attempt: answering while in progress, the result after. The backend decides what the learner may see. */
export default async function AttemptPage({ params }: PageProps<'/[lang]/student/exams/[attemptId]'>) {
  const { lang, attemptId } = await params;
  if (!isLocale(lang)) notFound();
  const [{ exams: t }, a] = await Promise.all([getDictionary(lang), getAttempt(attemptId)]);
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-6 lg:p-8">
      <Link href={`/${lang}/student/exams`} className="inline-flex flex-none items-center gap-1.5 text-sm text-subtle hover:underline">
        <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden="true" />
        {t.mineTitle}
      </Link>
      <header className="flex flex-none flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight" dir="auto">
          {a.exam.title}
        </h1>
        <p className="text-sm text-subtle">
          {t.attemptN.replace('{n}', String(a.number))} · {t.marksN.replace('{n}', String(a.exam.totalMarks))}
        </p>
      </header>
      {/* A fresh paper per status, so answers and timers start from what the server returned. */}
      <ExamPaper key={a.status} t={t} questions={a.questions} attempt={a} />
    </div>
  );
}
