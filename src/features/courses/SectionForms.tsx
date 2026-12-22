'use client';

import { ArrowDown, ArrowUp, Copy, Pencil, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import type { Dictionary } from '@/i18n/get-dictionary';
import { setCourseSectionsOffer } from '@/features/shell/course-sections-offer';
import { bff } from './client-api';
import { sectionSchema, type Section } from './types';

type T = Dictionary['courses'];

/** Publishes this course's sections to the chat so Edit section can open one. */
export function CourseSectionsBridge({
  lang,
  courseId,
  untitled,
  pickLabel,
  sections,
}: {
  lang: string;
  courseId: string;
  untitled: string;
  pickLabel: string;
  sections: { id: string; title: string }[];
}) {
  const router = useRouter();
  useEffect(() => {
    setCourseSectionsOffer({
      untitled,
      pickLabel,
      items: sections,
      open: (id) => {
        if (!sections.some((s) => s.id === id)) return;
        window.dispatchEvent(new Event('m3:show-chat'));
        router.push(`/${lang}/teacher/courses/${courseId}/sections/${encodeURIComponent(id)}`);
      },
    });
    return () => setCourseSectionsOffer(null);
  }, [courseId, lang, pickLabel, router, sections, untitled]);
  return null;
}

const STATUS_TONE: Record<Section['status'], string> = {
  draft: 'bg-field text-ink-muted',
  generating: 'bg-brand-soft text-brand',
  review: 'bg-amber-soft text-[#7A4E06]',
  ready: 'bg-success-soft text-success',
  failed: 'bg-danger-soft text-danger',
};

export function SectionList({ t, lang, courseId, sections }: { t: T; lang: string; courseId: string; sections: Section[] }) {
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
    const ids = sections.map((s) => s.id);
    const [x] = ids.splice(i, 1);
    if (!x) return;
    ids.splice(i + d, 0, x);
    void run(() => bff(`/courses/${courseId}/sections/order`, z.unknown(), { method: 'PUT', body: { ids } }));
  };
  const base = `/${lang}/teacher/courses/${courseId}/sections`;

  return (
    <ol className="flex flex-col gap-3">
      {sections.map((s, i) => (
        <li key={s.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-white p-4 shadow-card">
          <span className="flex size-9 flex-none items-center justify-center rounded-xl bg-brand-soft font-semibold text-brand">{i + 1}</span>
          <Link href={`${base}/${s.id}`} className="min-w-0 flex-1 hover:underline">
            <p className="break-words font-semibold">{s.title || t.untitledSection}</p>
            <p className="break-words text-sm text-subtle">{s.targetAudience}</p>
          </Link>
          <Badge className={STATUS_TONE[s.status]}>{t.status[s.status]}</Badge>
          <span className="text-xs text-subtle">
            {s.partCount} {t.parts}
            {s.durationMinutes ? ` · ${s.durationMinutes} ${t.minutes}` : ''}
          </span>
          <div className="flex gap-1">
            <Button type="button" variant="ghost" size="icon-sm" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label={t.moveUp} title={t.moveUp}>
              <ArrowUp aria-hidden="true" />
            </Button>
            <Button type="button" variant="ghost" size="icon-sm" disabled={busy || i === sections.length - 1} onClick={() => move(i, 1)} aria-label={t.moveDown} title={t.moveDown}>
              <ArrowDown aria-hidden="true" />
            </Button>
            <Link href={`${base}/${s.id}`} className={buttonVariants({ variant: 'ghost', size: 'icon-sm' })} aria-label={t.edit} title={t.edit}>
              <Pencil aria-hidden="true" />
            </Link>
            <Button type="button" variant="ghost" size="icon-sm" disabled={busy} onClick={() => void run(() => bff(`/sections/${s.id}/duplicate`, sectionSchema, { method: 'POST' }))} aria-label={t.duplicate} title={t.duplicate}>
              <Copy aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={busy}
              onClick={() => {
                if (confirm(t.confirmDelete)) void run(() => bff(`/sections/${s.id}`, z.unknown(), { method: 'DELETE' }));
              }}
              aria-label={t.delete}
              title={t.delete}
              className="text-danger hover:bg-danger-soft hover:text-danger"
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </div>
        </li>
      ))}
    </ol>
  );
}
