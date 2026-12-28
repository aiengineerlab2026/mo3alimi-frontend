import { ArrowLeft, ClipboardList, Layers } from 'lucide-react';
import Link from 'next/link';
import type { Dictionary } from '@/i18n/get-dictionary';

/** Back to the course, then Parts | Exam: the two sections of a lesson, as links (each is its own route). */
export function LessonTabs({ t, base, active, counts }: { t: Dictionary['courses']; base: string; active: 'parts' | 'exam'; /** Parts in the lesson, questions in its exams. */ counts?: { parts: number; questions: number } }) {
  const tabs = [
    { key: 'parts', href: base, label: t.lessonTabs.parts, icon: Layers, badge: counts ? String(counts.parts) : null },
    { key: 'exam', href: `${base}/exam`, label: t.lessonTabs.exam, icon: ClipboardList, badge: counts?.questions ? t.lessonTabs.questionsN.replace('{n}', String(counts.questions)) : null },
  ] as const;
  return (
    <nav aria-label={t.lessonTabs.label} className="mb-3 flex flex-none items-center gap-1 border-b border-line">
      <Link href={base.replace(/\/lessons\/[^/]+$/, '')} className="-mb-px me-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm text-subtle hover:text-ink">
        <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden="true" />
        {t.allLessons}
      </Link>
      <span className="me-1 h-5 w-px bg-line" aria-hidden="true" />
      {tabs.map(({ key, href, label, icon: Icon, badge }) => (
        <Link key={key} href={href} aria-current={key === active ? 'page' : undefined} className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium ${key === active ? 'border-brand text-brand' : 'border-transparent text-subtle hover:text-ink'}`}>
          <Icon className="size-4" aria-hidden="true" />
          {label}
          {badge ? <span className={`rounded-full px-[7px] py-px text-[11.5px] ${key === active ? 'bg-[#E7EEFC]' : 'bg-[#F3ECDF] dark:bg-field'}`}>{badge}</span> : null}
        </Link>
      ))}
    </nav>
  );
}
