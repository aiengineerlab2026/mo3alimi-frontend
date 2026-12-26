'use client';

import { GraduationCap } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { STUDENT_PREVIEW_EVENT, type StudentPreviewRequest } from '@/features/shell/lesson-parts-offer';
import type { Dictionary } from '@/i18n/get-dictionary';
import { CompanionView, Visual } from './CompanionView';
import { setCompanion, useCompanion } from './companion-view';
import { Markdown } from './Markdown';
import type { LessonDetail } from './types';

const DiagramCanvas = dynamic(() => import('./DiagramCanvas').then((m) => m.DiagramCanvas), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse rounded-xl bg-line-soft" aria-hidden="true" />,
});
const NO_HIGHLIGHT = { nodes: [], edges: [] };

/** A lesson read-only (assigned teacher, organization previewing a library course): saved parts with their diagrams, images and pages, and a student preview. */
export function LessonReadOnly({ t, note, detail }: { t: Dictionary['courses']; note: string; detail: LessonDetail }) {
  // A playing student preview fills the panel with the current part's material, as it does for the course's editors.
  const companion = useCompanion();
  useEffect(() => () => setCompanion(null), [detail.lesson.id]);
  const preview = () => window.dispatchEvent(new CustomEvent<StudentPreviewRequest>(STUDENT_PREVIEW_EVENT, { detail: { lessonId: detail.lesson.id, source: 'saved' } }));
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 flex-1 text-2xl font-semibold tracking-tight break-words">{detail.lesson.title || t.untitledLesson}</h1>
        {/* Hidden while a preview plays: Exit preview lives in the chat. */}
        {companion ? null : (
        <Button type="button" disabled={!detail.parts.length} onClick={preview} className="rounded-xl">
          <GraduationCap aria-hidden="true" />
          {t.actPreview}
        </Button>
        )}
      </div>
      <p className="text-sm text-ink-muted">{note}</p>
      {companion ? (
        <CompanionView t={t} />
      ) : (
      <ol className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
        {detail.parts.map((p) => (
          <li key={p.id} className="flex flex-col gap-1.5 rounded-2xl border border-line bg-white p-4 shadow-card dark:bg-panel">
            <h2 className="font-semibold" dir="auto">
              {p.position + 1}. {p.title}
            </h2>
            <div className="m3-prose text-[14px]" dir="auto">
              <Markdown>{p.content}</Markdown>
            </div>
            {p.question ? (
              <p className="text-sm font-medium" dir="auto">
                {p.question}
              </p>
            ) : null}
            {(() => {
              const diagram = p.diagramFocus && detail.diagrams.find((d) => d.id === p.diagramFocus?.diagramId);
              return diagram ? (
                <div className="mt-2 h-72 overflow-hidden rounded-xl border border-line">
                  <DiagramCanvas diagram={diagram} highlight={NO_HIGHLIGHT} follow={false} />
                </div>
              ) : null;
            })()}
            {p.visuals.map((v) => (
              <div key={`${v.documentId}:${v.unit}`} className="mt-2 flex h-72 flex-col overflow-hidden rounded-xl border border-line">
                <Visual t={t} visual={v} />
              </div>
            ))}
          </li>
        ))}
      </ol>
      )}
    </div>
  );
}
