'use client';

import { FileText } from 'lucide-react';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import type { Dictionary } from '@/i18n/get-dictionary';
import { bff } from './client-api';
import { DOC_KINDS, type PartVisual } from './types';

const unitSchema = z.object({ kind: z.enum(DOC_KINDS), fileName: z.string(), label: z.string().nullable(), text: z.string(), image: z.boolean() });
type Unit = z.output<typeof unitSchema>;

/** The reference pages/images of the part being narrated, fitted to the panel (no scrolling). */
export function CompanionView({ t, visuals }: { t: Dictionary['courses']; visuals: readonly PartVisual[] }) {
  return (
    <section aria-label={t.companionTitle} aria-live="polite" className="flex h-full min-h-80 min-w-0 flex-1 flex-col gap-3">
      {visuals.map((v) => (
        <Visual key={`${v.documentId}:${v.unit}`} t={t} visual={v} />
      ))}
    </section>
  );
}

function Visual({ t, visual }: { t: Dictionary['courses']; visual: PartVisual }) {
  const [unit, setUnit] = useState<Unit | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    bff(`/documents/${visual.documentId}/units/${visual.unit}`, unitSchema).then(
      (u) => live && setUnit(u),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, [visual.documentId, visual.unit]);
  const where = unit && unit.kind !== 'png' && unit.kind !== 'jpeg' && unit.kind !== 'webp' ? ` · ${unit.label ?? `${t.refs.unit[unit.kind]} ${visual.unit}`}` : '';
  return (
    <figure className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-card dark:bg-panel">
      <div className="flex min-h-0 flex-1 items-center justify-center bg-field p-2">
        {unit?.image && !failed ? (
          // eslint-disable-next-line @next/next/no-img-element -- private, session-authenticated page image
          <img src={`/api/v1/documents/${visual.documentId}/units/${visual.unit}/image`} alt={visual.caption} className="max-h-full max-w-full object-contain" onError={() => setFailed(true)} />
        ) : unit ? (
          <div className="flex max-h-full w-full flex-col gap-2 overflow-hidden p-3">
            <FileText className="size-5 flex-none text-subtle" aria-hidden="true" />
            <p className="m3-prose line-clamp-[14] text-sm whitespace-pre-wrap" dir="auto">
              {unit.text}
            </p>
          </div>
        ) : failed ? (
          <p className="text-sm text-subtle">{t.companionMissing}</p>
        ) : (
          <span className="size-full animate-pulse rounded-xl bg-line-soft" aria-hidden="true" />
        )}
      </div>
      <figcaption className="flex-none border-t border-line px-3 py-2 text-sm">
        <span className="font-medium" dir="auto">
          {visual.caption}
        </span>
        {unit ? (
          <span className="text-xs text-subtle" dir="auto">
            {' '}
            · {unit.fileName}
            {where}
          </span>
        ) : null}
      </figcaption>
    </figure>
  );
}
