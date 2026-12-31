'use client';

import Link from 'next/link';
import { useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { writes } from './client-api';

/**
 * The exam (or assessment) last open in each lesson's Exam tab, kept in memory while the app is open: switching to
 * Parts and back reopens it instead of the exam list. A reload starts from the list again.
 * ponytail: a remembered exam that was deleted meanwhile 404s once; clear the entry on 404 if that bites.
 */
const last = new Map<string, string>();
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export function rememberExamTab(lessonId: string, href: string) {
  last.set(lessonId, href);
  listeners.forEach((fn) => fn());
}

/** Placed on an Exam tab page: remembers what it shows. */
export function RememberExamTab({ lessonId, href }: { lessonId: string; href: string }) {
  useEffect(() => rememberExamTab(lessonId, href), [lessonId, href]);
  return null;
}

/**
 * A lesson tab: fully prefetched, so switching tabs shows the other one at once (reused for `staleTimes.static`, 30 s).
 * After any edit the href carries the write count, a new cache key, so that switch fetches fresh data instead.
 * ponytail: the `?v=` shows in the address bar after an edit; harmless (pages ignore it).
 */
export function LessonTabLink({ href, className, current, children }: { href: string; className: string; current: boolean; children: ReactNode }) {
  const v = useSyncExternalStore(writes.subscribe, writes.count, () => 0);
  return (
    <Link href={v ? `${href}?v=${v}` : href} prefetch aria-current={current ? 'page' : undefined} className={className}>
      {children}
    </Link>
  );
}

/** The Exam tab link: the remembered exam, else the lesson's exam list. */
export function ExamTabLink({ lessonId, href, className, current, children }: { lessonId: string; href: string; className: string; current: boolean; children: ReactNode }) {
  const to = useSyncExternalStore(subscribe, () => last.get(lessonId) ?? href, () => href);
  return (
    <LessonTabLink href={to} className={className} current={current}>
      {children}
    </LessonTabLink>
  );
}
