'use client';

import { FileText, Loader2, Locate, Maximize2, Minimize2, Pencil, RefreshCw, Trash2, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { cn } from 'cn';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Dictionary } from '@/i18n/get-dictionary';
import { bff } from './client-api';
import { setCompanionFollow, setCompanionView, useCompanion } from './companion-view';
import { DOC_KINDS, diagramSchema, isImageKind, type MaterialView, type PartVisual, type SectionDiagram } from './types';

const DiagramCanvas = dynamic(() => import('./DiagramCanvas').then((m) => m.DiagramCanvas), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse rounded-xl bg-line-soft" aria-hidden="true" />,
});

const unitSchema = z.object({ kind: z.enum(DOC_KINDS), fileName: z.string(), label: z.string().nullable(), text: z.string(), image: z.boolean() });
type Unit = z.output<typeof unitSchema>;
const detailSchema = z.object({ diagrams: z.array(diagramSchema).default([]) });

type T = Dictionary['courses'];

const VIEWS: MaterialView[] = ['diagram', 'image', 'page', 'chat'];

/** Lesson material: shared diagrams, reference pages/images, or chat-only. Playback highlight lives in the companion store. */
export function CompanionView({
  t,
  sectionId,
  onChanged,
}: {
  t: T;
  sectionId: string;
  onChanged: () => Promise<void>;
}) {
  const state = useCompanion();
  const [full, setFull] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const m = t.material;
  if (!state) return null;
  const diagram = state.diagrams.find((d) => d.id === state.diagramId) ?? state.diagrams[0];
  const visual = state.visuals[0];
  const view = state.view;
  const can = {
    diagram: state.diagrams.length > 0,
    image: !!visual && isImageKind(visual.kind),
    page: !!visual && !isImageKind(visual.kind),
    chat: true,
  };
  return (
    <section
      aria-label={t.companionTitle}
      aria-live="polite"
      className={cn('flex min-h-80 min-w-0 flex-1 flex-col gap-2', full && 'fixed inset-0 z-50 bg-page p-4')}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <div role="tablist" aria-label={t.companionTitle} className="flex flex-wrap gap-1">
          {VIEWS.map((v) => (
            <Button
              key={v}
              type="button"
              role="tab"
              size="sm"
              variant={view === v ? 'default' : 'ghost'}
              aria-selected={view === v}
              disabled={!can[v]}
              onClick={() => setCompanionView(v)}
              className="rounded-lg"
            >
              {v === 'diagram' && diagram?.kind === 'chart' ? m.chart : m[v]}
            </Button>
          ))}
        </div>
        <Button type="button" size="sm" variant={state.override ? 'ghost' : 'outline'} onClick={() => setCompanionView('auto')} className="rounded-lg">
          {m.auto}
        </Button>
        <span className="flex-1" />
        {view === 'diagram' && diagram ? (
          <>
            <Button type="button" size="icon-sm" variant={state.follow ? 'default' : 'ghost'} aria-pressed={state.follow} aria-label={m.follow} title={m.follow} onClick={() => setCompanionFollow(!state.follow)} className="rounded-lg">
              <Locate aria-hidden="true" />
            </Button>
            <Button type="button" size="icon-sm" variant="ghost" aria-label={full ? m.exitFullscreen : m.fullscreen} title={full ? m.exitFullscreen : m.fullscreen} onClick={() => setFull((v) => !v)} className="rounded-lg">
              {full ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
            </Button>
            <Button type="button" size="icon-sm" variant="ghost" aria-label={m.edit} title={m.edit} onClick={() => setEditing((v) => !v)} className="rounded-lg">
              <Pencil aria-hidden="true" />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              disabled={busy}
              aria-label={m.regenerate}
              title={m.regenerate}
              onClick={() => {
                setBusy(true);
                void bff(`/sections/${sectionId}/diagrams/${diagram.id}/regenerate`, detailSchema, { method: 'POST' })
                  .then(() => onChanged())
                  .finally(() => setBusy(false));
              }}
              className="rounded-lg"
            >
              {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <RefreshCw aria-hidden="true" />}
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              disabled={busy}
              aria-label={m.remove}
              title={m.remove}
              onClick={() => {
                if (!confirm(m.removeConfirm)) return;
                setBusy(true);
                void bff(`/sections/${sectionId}/diagrams/${diagram.id}`, detailSchema, { method: 'DELETE' })
                  .then(() => onChanged())
                  .finally(() => setBusy(false));
              }}
              className="rounded-lg text-danger"
            >
              <Trash2 aria-hidden="true" />
            </Button>
          </>
        ) : null}
        {full ? (
          <Button type="button" size="icon-sm" variant="ghost" aria-label={m.exitFullscreen} onClick={() => setFull(false)} className="rounded-lg">
            <X aria-hidden="true" />
          </Button>
        ) : null}
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-card dark:bg-panel">
        {view === 'chat' ? (
          <div className="flex flex-1 items-center justify-center p-6 text-sm text-subtle">{m.chat}</div>
        ) : view === 'diagram' && diagram ? (
          editing ? (
            <DiagramEditor
              t={t}
              diagram={diagram}
              busy={busy}
              onCancel={() => setEditing(false)}
              onSave={async (next) => {
                setBusy(true);
                try {
                  await bff(`/sections/${sectionId}/diagrams/${next.id}`, detailSchema, { method: 'PATCH', body: next });
                  setEditing(false);
                  await onChanged();
                } finally {
                  setBusy(false);
                }
              }}
            />
          ) : (
            <DiagramCanvas diagram={diagram} highlight={state.highlight} follow={state.follow} />
          )
        ) : view === 'diagram' ? (
          <p className="m-auto p-6 text-sm text-subtle">{m.empty}</p>
        ) : visual ? (
          <Visual t={t} visual={visual} />
        ) : (
          <p className="m-auto p-6 text-sm text-subtle">{t.companionMissing}</p>
        )}
      </div>
    </section>
  );
}

function DiagramEditor({
  t,
  diagram,
  busy,
  onSave,
  onCancel,
}: {
  t: T;
  diagram: SectionDiagram;
  busy: boolean;
  onSave: (d: SectionDiagram) => Promise<void>;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(diagram.title);
  const [nodes, setNodes] = useState(diagram.nodes);
  return (
    <form
      className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-4"
      onSubmit={(e) => {
        e.preventDefault();
        void onSave({ ...diagram, title: title.trim() || diagram.title, nodes: nodes.map((n) => ({ ...n, label: n.label.trim() || n.id })) });
      }}
    >
      <div className="flex flex-col gap-1">
        <Label htmlFor="diagram-title">{t.f.title}</Label>
        <Input id="diagram-title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} className="rounded-xl" dir="auto" />
      </div>
      <ol className="flex flex-col gap-2">
        {nodes.map((n, i) => (
          <li key={n.id} className="flex flex-col gap-1">
            <Label htmlFor={`diagram-node-${n.id}`}>{t.material.node.replace('{n}', String(i + 1))}</Label>
            <Input
              id={`diagram-node-${n.id}`}
              value={n.label}
              maxLength={80}
              dir="auto"
              onChange={(e) => setNodes((cur) => cur.map((x) => (x.id === n.id ? { ...x, label: e.target.value } : x)))}
              className="rounded-xl"
            />
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" disabled={busy} className="rounded-xl">
          {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
          {t.material.save}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel} className="rounded-xl">
          {t.material.cancel}
        </Button>
      </div>
    </form>
  );
}

function Visual({ t, visual }: { t: T; visual: PartVisual }) {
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
    <figure className="flex min-h-0 flex-1 flex-col overflow-hidden">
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
