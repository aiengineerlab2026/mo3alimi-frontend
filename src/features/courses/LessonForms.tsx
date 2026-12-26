'use client';

import { ArrowDown, ArrowUp, Copy, Pencil, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import type { Dictionary } from '@/i18n/get-dictionary';
import { setCourseLessonsOffer } from '@/features/shell/course-lessons-offer';
import { bff } from './client-api';
import { lessonSchema, type Lesson } from './types';

type T = Dictionary['courses'];

/** Publishes this course's lessons to the chat so Edit lesson can open one. */
export function CourseLessonsBridge({
  lang,
  courseId,
  untitled,
  pickLabel,
  lessons,
  canEdit = true,
}: {
  lang: string;
  courseId: string;
  untitled: string;
  pickLabel: string;
  lessons: { id: string; title: string }[];
  canEdit?: boolean;
}) {
  const router = useRouter();
  useEffect(() => {
    setCourseLessonsOffer({
      canEdit,
      untitled,
      pickLabel,
      items: lessons,
      open: (id) => {
        if (!lessons.some((s) => s.id === id)) return;
        window.dispatchEvent(new Event('m3:show-chat'));
        router.push(`/${lang}/teacher/courses/${courseId}/lessons/${encodeURIComponent(id)}`);
      },
    });
    return () => setCourseLessonsOffer(null);
  }, [canEdit, courseId, lang, pickLabel, router, lessons, untitled]);
  return null;
}

const STATUS_TONE: Record<Lesson['status'], string> = {
  draft: 'bg-field text-ink-muted',
  generating: 'bg-brand-soft text-brand',
  review: 'bg-amber-soft text-[#7A4E06]',
  ready: 'bg-success-soft text-success',
  failed: 'bg-danger-soft text-danger',
};

export function LessonList({ t, lang, courseId, lessons, canEdit = true }: { t: T; lang: string; courseId: string; lessons: Lesson[]; canEdit?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      router.refresh();
    } finally {
      setBusy(false);
    }
  };
  const move = (i: number, d: -1 | 1) => {
    const ids = lessons.map((s) => s.id);
    const [x] = ids.splice(i, 1);
    if (!x) return;
    ids.splice(i + d, 0, x);
    void run(() => bff(`/courses/${courseId}/lessons/order`, z.unknown(), { method: 'PUT', body: { ids } }));
  };
  const base = `/${lang}/teacher/courses/${courseId}/lessons`;

  return (
    <ol className="flex flex-col gap-3">
      {lessons.map((s, i) => (
        <li key={s.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-white p-4 shadow-card">
          <span className="flex size-9 flex-none items-center justify-center rounded-xl bg-brand-soft font-semibold text-brand">{i + 1}</span>
          <Link href={`${base}/${s.id}`} className="min-w-0 flex-1 hover:underline">
            <p className="break-words font-semibold">{s.title || t.untitledLesson}</p>
            <p className="break-words text-sm text-subtle">{s.targetAudience}</p>
          </Link>
          {/* Unsaved drafts are shown once, in the course save bar, not as a per-lesson badge. */}
          {s.status === 'review' ? null : <Badge className={STATUS_TONE[s.status]}>{t.status[s.status]}</Badge>}
          <span className="text-xs text-subtle">
            {s.partCount} {t.parts}
            {s.durationMinutes ? ` · ${s.durationMinutes} ${t.minutes}` : ''}
          </span>
          {canEdit ? (
          <div className="flex gap-1">
            <Button type="button" variant="ghost" size="icon-sm" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label={t.moveUp} title={t.moveUp}>
              <ArrowUp aria-hidden="true" />
            </Button>
            <Button type="button" variant="ghost" size="icon-sm" disabled={busy || i === lessons.length - 1} onClick={() => move(i, 1)} aria-label={t.moveDown} title={t.moveDown}>
              <ArrowDown aria-hidden="true" />
            </Button>
            <Link href={`${base}/${s.id}`} className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })} aria-label={t.edit} title={t.edit}>
              <Pencil aria-hidden="true" />
            </Link>
            <Button type="button" variant="ghost" size="icon-sm" disabled={busy} onClick={() => void run(() => bff(`/lessons/${s.id}/duplicate`, lessonSchema, { method: 'POST' }))} aria-label={t.duplicate} title={t.duplicate}>
              <Copy aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={busy}
              onClick={() => {
                if (confirm(t.confirmDelete)) void run(() => bff(`/lessons/${s.id}`, z.unknown(), { method: 'DELETE' }));
              }}
              aria-label={t.delete}
              title={t.delete}
              className="text-danger hover:bg-danger-soft hover:text-danger"
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
