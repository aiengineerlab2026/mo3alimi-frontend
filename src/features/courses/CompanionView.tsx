'use client';

import { ChartColumn, Ellipsis, FileText, Image as ImageIcon, Loader2, Locate, Maximize2, MessageSquare, Minimize2, Pencil, RefreshCw, Trash2, Wand2, Workflow, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { cn } from 'cn';
import { z } from 'zod';
import { EmptyPanel } from '@/components/page-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Dictionary } from '@/i18n/get-dictionary';
import { bff } from './client-api';
import { setCompanionFollow, setCompanionView, useCompanion } from './companion-view';
import { DOC_KINDS, diagramSchema, isImageKind, type PartVisual, type SectionDiagram } from './types';

const DiagramCanvas = dynamic(() => import('./DiagramCanvas').then((m) => m.DiagramCanvas), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse rounded-xl bg-line-soft" aria-hidden="true" />,
});

const unitSchema = z.object({ kind: z.enum(DOC_KINDS), fileName: z.string(), label: z.string().nullable(), text: z.string(), image: z.boolean() });
type Unit = z.output<typeof unitSchema>;
const detailSchema = z.object({ diagrams: z.array(diagramSchema).default([]) });

type T = Dictionary['courses'];

const VIEWS = ['diagram', 'image', 'page'] as const;
const VIEW_ICON = { diagram: Workflow, image: ImageIcon, page: FileText } as const;
const pill = 'h-8 gap-1.5 rounded-full px-3 text-[13px]';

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
  const [more, setMore] = useState(false);
  const m = t.material;
  // Nothing to show yet (e.g. right after a preview ends): the standard empty placeholder, never a blank panel.
  if (!state) return <EmptyPanel />;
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
      {/* Pill modes; the rarer ones (chat only, automatic) sit under ···. */}
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label={t.companionTitle} className="flex flex-wrap gap-1">
          {VIEWS.map((v) => {
            const ViewIcon = v === 'diagram' && diagram?.kind === 'chart' ? ChartColumn : VIEW_ICON[v];
            return (
              <Button
                key={v}
                type="button"
                role="tab"
                size="sm"
                variant={view === v ? 'default' : 'outline'}
                aria-selected={view === v}
                disabled={!can[v]}
                onClick={() => setCompanionView(v)}
                className={cn(pill, view === v ? 'bg-ink text-white hover:bg-ink/90' : 'text-ink-muted')}
              >
                <ViewIcon aria-hidden="true" />
                {v === 'diagram' && diagram?.kind === 'chart' ? m.chart : m[v]}
              </Button>
            );
          })}
          <span className="relative">
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-expanded={more}
              aria-label={`${m.chat} · ${m.auto}`}
              title={`${m.chat} · ${m.auto}`}
              onClick={() => setMore((o) => !o)}
              className={cn(pill, 'px-2.5', view === 'chat' && 'bg-ink text-white hover:bg-ink/90')}
            >
              <Ellipsis aria-hidden="true" />
            </Button>
            {more ? (
              <span className="absolute top-full z-20 mt-1 flex min-w-40 flex-col gap-0.5 rounded-xl border border-line bg-white p-1 shadow-card start-0 dark:bg-panel">
                <Button type="button" size="sm" variant="ghost" role="tab" aria-selected={view === 'chat'} onClick={() => { setCompanionView('chat'); setMore(false); }} className="justify-start rounded-lg">
                  <MessageSquare aria-hidden="true" />
                  {m.chat}
                </Button>
                <Button type="button" size="sm" variant="ghost" aria-pressed={!state.override} onClick={() => { setCompanionView('auto'); setMore(false); }} className="justify-start rounded-lg">
                  <Wand2 aria-hidden="true" />
                  {m.auto}
                </Button>
              </span>
            ) : null}
          </span>
        </div>
        <span className="flex-1" />
        {view === 'diagram' && diagram ? (
          <div className="flex items-center rounded-xl border border-line p-[3px]">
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
            <span className="mx-0.5 h-[18px] w-px bg-line" aria-hidden="true" />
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
          </div>
        ) : null}
        {full ? (
          <Button type="button" size="icon-sm" variant="ghost" aria-label={m.exitFullscreen} onClick={() => setFull(false)} className="rounded-lg">
            <X aria-hidden="true" />
          </Button>
        ) : null}
      </div>
      {view === 'diagram' && diagram && !editing ? (
        <div className="flex flex-col gap-0.5 px-0.5" dir="auto">
          <span className="text-xs font-medium tracking-[.08em] text-[#7A4E06] uppercase">{diagram.kind === 'chart' ? m.chart : m.diagram}</span>
          <h3 className="text-[19px] font-semibold text-ink">{diagram.title}</h3>
        </div>
      ) : null}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[18px] border border-line bg-white shadow-card dark:bg-panel">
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
            <DiagramCanvas diagram={diagram} highlight={state.highlight} revealed={state.revealed} follow={state.follow} />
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
