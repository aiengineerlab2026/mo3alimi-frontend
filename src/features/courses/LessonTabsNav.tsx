'use client';

import { ArrowLeft, ClipboardList, Layers, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { MouseEvent, ReactNode } from 'react';
import { ExamTabLink, LessonTabLink } from './exam-tab-memory';
import { GenerationPercent } from './GenerationPercent';
import type { Stage } from './generation-progress';
import { RefreshWhile } from './RefreshWhile';

type Tab = 'parts' | 'exam';

/** In a LessonWorkspace the path is the tab: the lesson's own path is Parts, anything under /exam is Exam. */
export function useLessonTab(base: string, fallback: Tab): Tab {
  const path = usePathname();
  return path === base ? 'parts' : path.startsWith(`${base}/exam`) ? 'exam' : fallback;
}

/**
 * Shows one tab's panel; the other stays mounted (hidden), so switching keeps both in memory: no request, no reset.
 * ponytail: both panels are always rendered; split them back into routes if a tab gets heavy.
 */
export function LessonTabPanel({ base, tab, initial, children }: { base: string; tab: Tab; initial: Tab; children: ReactNode }) {
  const shown = useLessonTab(base, initial) === tab;
  return (
    <div role="tabpanel" hidden={!shown} className={shown ? 'flex min-h-0 flex-1 flex-col' : undefined}>
      {children}
    </div>
  );
}

const lessonIdOf = (base: string) => base.slice(base.lastIndexOf('/') + 1);

export function LessonTabsNav({ labels, base, active, partsCount, busy, examHref, sig }: { labels: { label: string; parts: string; exam: string; allLessons: string; generating: string; questions: string | null }; base: string; active: Tab; partsCount: number | null; busy: { parts: Stage | null; exam: Stage | null } | null; examHref: string | null; sig: string | null }) {
  const inMemory = examHref !== null;
  const current = useLessonTab(base, active);
  const on = inMemory ? current : active;
  // Switch in memory: only the address changes (Next keeps usePathname in step with pushState); panels follow it.
  const go = (href: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; // new tab/window still opens the route
    e.preventDefault();
    if (window.location.pathname !== href) window.history.pushState(null, '', href);
  };
  const tabs = [
    { key: 'parts', href: base, label: labels.parts, icon: Layers, badge: partsCount === null ? null : String(partsCount) },
    { key: 'exam', href: examHref ?? `${base}/exam`, label: labels.exam, icon: ClipboardList, badge: labels.questions },
  ] as const;
  return (
    <nav aria-label={labels.label} className="mb-3 flex flex-none items-center gap-1 border-b border-line">
      <RefreshWhile active={!!(busy?.parts ?? busy?.exam)} {...(sig !== null && { watch: { lessonId: lessonIdOf(base), sig } })} />
      <Link href={base.replace(/\/lessons\/[^/]+$/, '')} className="-mb-px me-2 inline-flex items-center gap-1.5 rounded-lg px-2 py-2 text-sm text-subtle hover:text-ink">
        <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden="true" />
        {labels.allLessons}
      </Link>
      <span className="me-1 h-5 w-px bg-line" aria-hidden="true" />
      {tabs.map(({ key, href, label, icon: Icon, badge }) => {
        const stage = busy?.[key] ?? null;
        const className = `-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-medium ${key === on ? 'border-brand text-brand' : 'border-transparent text-subtle hover:text-ink'}`;
        const inner = (
          <>
            {stage ? <Loader2 className="size-4 animate-spin" aria-label={labels.generating} /> : <Icon className="size-4" aria-hidden="true" />}
            {label}
            {stage ? <GenerationPercent stage={stage} /> : null}
            {badge ? <span className={`rounded-full px-[7px] py-px text-[11.5px] ${key === on ? 'bg-[#E7EEFC]' : 'bg-[#F3ECDF] dark:bg-field'}`}>{badge}</span> : null}
          </>
        );
        if (inMemory)
          return (
            <a key={key} href={href} onClick={go(href)} aria-current={key === on ? 'page' : undefined} className={className}>
              {inner}
            </a>
          );
        // Route tabs: the Exam tab reopens the exam last open in it (kept in memory while switching tabs).
        return key === 'exam' ? (
          <ExamTabLink key={key} lessonId={lessonIdOf(base)} href={href} className={className} current={key === on}>
            {inner}
          </ExamTabLink>
        ) : (
          <LessonTabLink key={key} href={href} className={className} current={key === on}>
            {inner}
          </LessonTabLink>
        );
      })}
    </nav>
  );
}
