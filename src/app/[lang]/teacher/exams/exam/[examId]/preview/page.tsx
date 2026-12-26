import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ExamPaper } from '@/features/exams/ExamPaper';
import { getPreview } from '@/features/exams/server';
import { isLocale } from '@/i18n/config';
import { getDictionary } from '@/i18n/get-dictionary';

/** The exam exactly as learners get it (no keys); answers here are not saved. */
export default async function ExamPreview({ params }: PageProps<'/[lang]/teacher/exams/exam/[examId]/preview'>) {
  const { lang, examId } = await params;
  if (!isLocale(lang)) notFound();
  const [{ exams: t }, p] = await Promise.all([getDictionary(lang), getPreview(examId)]);
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-6 lg:p-8">
      <Link href={`/${lang}/teacher/exams/exam/${examId}`} className="inline-flex flex-none items-center gap-1.5 text-sm text-subtle hover:underline">
        <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden="true" />
        {t.backToExam}
      </Link>
      <header className="flex flex-none flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight" dir="auto">
          {p.exam.title}
        </h1>
        <p className="text-sm text-subtle">
          {t.previewNote} · {t.marksN.replace('{n}', String(p.exam.totalMarks))}
          {p.exam.timeLimitMinutes ? ` · ${t.minutesN.replace('{n}', String(p.exam.timeLimitMinutes))}` : ''}
        </p>
      </header>
      <ExamPaper t={t} questions={p.questions} />
    </div>
  );
}
