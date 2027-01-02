'use client';

import { BookmarkPlus, Download, FileText, Film, Loader2, Locate, Maximize2, Minimize2, Pencil, RefreshCw, RotateCcw, Sparkles, Trash2, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { cn } from 'cn';
import { z } from 'zod';
import { EmptyPanel } from '@/components/page-layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { Dictionary } from '@/i18n/get-dictionary';
import { bff } from './client-api';
import { setCompanionFollow, useCompanion } from './companion-view';
import { downloadFromPanel, NOTE_SVG_MAX, panelToSvg } from './download-material';
import { LessonNotes } from './LessonNotes';
import { useNotesAllowed } from '@/lib/notes-allowed';
import { clipLessonNote, type NoteClip } from './lesson-notes';
import { PartVideoPlayer } from './PartVideoPlayer';
import { DockDivider, dockButton } from './ToolDock';
import { DOC_KINDS, diagramSchema, isImageKind, visualSrc, type PartVisual, type LessonDiagram } from './types';

const DiagramCanvas = dynamic(() => import('./DiagramCanvas').then((m) => m.DiagramCanvas), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse rounded-xl bg-line-soft" aria-hidden="true" />,
});

const unitSchema = z.object({ kind: z.enum(DOC_KINDS), fileName: z.string(), label: z.string().nullable(), text: z.string(), image: z.boolean() });
type Unit = z.output<typeof unitSchema>;
const detailSchema = z.object({ diagrams: z.array(diagramSchema).default([]) });

type T = Dictionary['courses'];

const tile = 'size-9 rounded-[10px] bg-[#F3ECDF] text-ink-muted hover:bg-[#EADFCB] hover:text-ink dark:bg-field dark:hover:bg-line-soft';

/**
 * Lesson material: shared diagrams, reference pages/images, or chat-only. Playback highlight lives in the companion store.
 * Without `onChanged` (a learner) the material is read-only: no diagram editing tools.
 */
export function CompanionView({
  t,
  lessonId,
  onChanged,
  notes = true,
}: {
  t: T;
  lessonId?: string;
  onChanged?: () => Promise<void>;
  /** The notes panel; off where the page already renders one. */
  notes?: boolean;
}) {
  const canEdit = !!lessonId && !!onChanged;
  const state = useCompanion();
  const notesAllowed = useNotesAllowed();
  const [full, setFull] = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dlError, setDlError] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const m = t.material;
  // Nothing to show yet (e.g. right after a preview ends): the standard empty placeholder, never a blank panel.
  if (!state) {
    return (
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
        <EmptyPanel />
        {notes ? <LessonNotes t={t.notes} /> : null}
      </div>
    );
  }
  if (state.card) {
    const c = state.card;
    return (
      <section aria-label={c.title} className="relative flex min-h-80 min-w-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 rounded-[18px] border border-[#EFE6D4] bg-[#FFFDF8] p-8 text-center dark:border-line dark:bg-panel">
          <span className="text-xs font-medium tracking-[.08em] text-[#7A4E06] uppercase">{m.partTitle}</span>
          <h3 className="max-w-xl text-[28px] leading-tight font-semibold text-balance text-ink" dir="auto">
            {c.title}
          </h3>
          {c.status === 'generating' ? (
            <p role="status" className="flex items-center gap-2 text-sm text-ink-muted">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              {m.generatingImage}
            </p>
          ) : c.status === 'failed' ? (
            <p role="alert" className="text-sm text-danger">
              {m.imageFailed}
            </p>
          ) : null}
        </div>
        {notes ? <LessonNotes t={t.notes} /> : null}
      </section>
    );
  }
  if (state.picture && !state.video) {
    const p = state.picture;
    return (
      <section aria-label={m.tutorPicture} className="relative flex min-h-80 min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-center gap-2 px-0.5">
          <Sparkles className="size-4 text-ink-muted" aria-hidden="true" />
          <h3 className="text-[19px] font-semibold text-ink">{m.tutorPicture}</h3>
          {notesAllowed && p.src ? (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={t.notes.add}
              title={t.notes.add}
              onClick={() => {
                const root = panel.current;
                const next: NoteClip = { kind: 'image', title: m.tutorPicture, text: '' };
                // The picture is a same-origin object URL: embedded into the note as an SVG like any lesson image.
                if (!root) return clipLessonNote(next, t.notes.added);
                void panelToSvg(root, NOTE_SVG_MAX).then(
                  (svg) => clipLessonNote({ ...next, svg }, t.notes.added),
                  () => clipLessonNote(next, t.notes.added),
                );
              }}
              className={cn(tile, 'ms-auto')}
            >
              <BookmarkPlus aria-hidden="true" />
            </Button>
          ) : null}
        </div>
        <div ref={panel} className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-[18px] border border-line bg-white p-3 shadow-card dark:bg-panel">
          {p.src ? (
            // eslint-disable-next-line @next/next/no-img-element -- a same-origin object URL from the BFF, not optimisable
            <img src={p.src} alt={m.tutorPicture} className="max-h-full max-w-full rounded-xl object-contain" />
          ) : p.status === 'failed' ? (
            <p role="alert" className="text-sm text-danger">
              {m.tutorPictureFailed}
            </p>
          ) : (
            <p role="status" className="flex items-center gap-2 text-sm text-ink-muted">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              {m.tutorPictureDrawing}
            </p>
          )}
        </div>
        {notes ? <LessonNotes t={t.notes} /> : null}
      </section>
    );
  }
  if (state.video) {
    return (
      <section aria-label={m.video} className="relative flex min-h-80 min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-center gap-2 px-0.5">
          <Film className="size-4 text-ink-muted" aria-hidden="true" />
          <h3 className="text-[19px] font-semibold text-ink">{m.video}</h3>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[18px] border border-line bg-white shadow-card dark:bg-panel">
          <PartVideoPlayer video={state.video} labels={{ failed: m.videoFailed, retry: m.videoRetry, captions: t.video.hasCaptions }} />
        </div>
        {notes ? <LessonNotes t={t.notes} /> : null}
      </section>
    );
  }
  const diagram = state.diagrams.find((d) => d.id === state.diagramId) ?? state.diagrams[0];
  const visual = state.visuals[0];
  const view = state.view;
  // Diagram tools live in the dark dock at the bottom of the canvas.
  const tools = diagram ? (
    <>
      <Button type="button" size="icon-sm" variant="ghost" aria-pressed={state.follow} aria-label={m.follow} title={m.follow} onClick={() => setCompanionFollow(!state.follow)} className={dockButton}>
        <Locate aria-hidden="true" />
      </Button>
      <Button type="button" size="icon-sm" variant="ghost" aria-label={full ? m.exitFullscreen : m.fullscreen} title={full ? m.exitFullscreen : m.fullscreen} onClick={() => setFull((v) => !v)} className={dockButton}>
        {full ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
      </Button>
      {canEdit ? (
      <>
      <Button type="button" size="icon-sm" variant="ghost" aria-label={m.edit} title={m.edit} onClick={() => setEditing((v) => !v)} className={dockButton}>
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
          void bff(`/lessons/${lessonId ?? ''}/diagrams/${diagram.id}/regenerate`, detailSchema, { method: 'POST' })
            .then(() => onChanged?.())
            .finally(() => setBusy(false));
        }}
        className={dockButton}
      >
        {busy ? <Loader2 className="animate-spin" aria-hidden="true" /> : <RefreshCw aria-hidden="true" />}
      </Button>
      <DockDivider />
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
          void bff(`/lessons/${lessonId ?? ''}/diagrams/${diagram.id}`, detailSchema, { method: 'DELETE' })
            .then(() => onChanged?.())
            .finally(() => setBusy(false));
        }}
        className={cn(dockButton, 'text-[#F4A29A] hover:text-[#FFC4BD]')}
      >
        <Trash2 aria-hidden="true" />
      </Button>
      </>
      ) : null}
    </>
  ) : null;
  return (
    <section
      aria-label={t.companionTitle}
      aria-live="polite"
     
      className={cn('relative flex min-h-80 min-w-0 flex-1 flex-col gap-2', full && 'fixed inset-0 z-50 bg-page p-4')}
    >
      {/* Material follows the playing part; only the clip/download actions sit above it. */}
      <div className="flex flex-wrap items-center gap-2.5 empty:hidden">
        {view !== 'chat' && (diagram || visual) ? (
          <div className="ms-auto flex items-center gap-1.5">
            {notesAllowed ? (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={busy}
              aria-label={t.notes.add}
              title={t.notes.add}
              onClick={() => {
                const root = panel.current;
                const added = t.notes.added;
                const clip = (next: NoteClip) => {
                  if (!root) {
                    clipLessonNote(next, added);
                    return;
                  }
                  void panelToSvg(root, NOTE_SVG_MAX).then(
                    (svg) => clipLessonNote({ ...next, svg }, added),
                    () => clipLessonNote(next, added),
                  );
                };
                if (view === 'diagram' && diagram) {
                  clip({
                    kind: diagram.kind === 'chart' ? 'chart' : 'diagram',
                    title: diagram.title,
                    text: diagram.nodes.map((n) => [n.label, n.description].filter(Boolean).join(': ')).join('\n'),
                  });
                  return;
                }
                if (!visual) return;
                void bff(`/documents/${visual.documentId}/units/${visual.unit}`, unitSchema).then(
                  (u) =>
                    clip({
                      kind: isImageKind(visual.kind) ? 'image' : 'page',
                      title: visual.caption || u.fileName,
                      text: [visual.caption, u.text].filter(Boolean).join('\n\n'),
                    }),
                  () =>
                    clip({
                      kind: isImageKind(visual.kind) ? 'image' : 'page',
                      title: visual.caption || visual.fileName || m[view === 'image' ? 'image' : 'page'],
                      text: visual.caption,
                    }),
                );
              }}
              className={tile}
            >
              <BookmarkPlus aria-hidden="true" />
            </Button>
            ) : null}
            <Button
              type="button"
              size="icon"
              variant="ghost"
              disabled={busy}
              aria-label={t.notes.download}
              title={t.notes.download}
              onClick={() => {
                const root = panel.current;
                if (!root) return;
                setDlError(false);
                void downloadFromPanel(root, (view === 'diagram' && diagram ? diagram.title : visual?.caption || visual?.fileName) || m[view === 'image' ? 'image' : view === 'page' ? 'page' : 'diagram']).catch(() => setDlError(true));
              }}
              className={tile}
            >
              <Download aria-hidden="true" />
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
      {dlError ? (
        <p role="alert" className="px-0.5 text-xs text-danger">
          {t.notes.downloadFail}
        </p>
      ) : null}
      <div ref={panel} className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[18px] border border-[#EFE6D4] bg-[#FFFDF8] dark:border-line dark:bg-panel">
        {view === 'chat' ? (
          <EmptyPanel />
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
                  await bff(`/lessons/${lessonId ?? ''}/diagrams/${next.id}`, detailSchema, { method: 'PATCH', body: next });
                  setEditing(false);
                  await onChanged?.();
                } finally {
                  setBusy(false);
                }
              }}
            />
          ) : (
            <DiagramCanvas diagram={diagram} highlight={state.highlight} revealed={state.revealed} follow={state.follow} focusNodes={state.focusNodes} labels={m.details} zoom={m} tools={tools} />
          )
        ) : view === 'diagram' ? (
          <p className="m-auto p-6 text-sm text-subtle">{m.empty}</p>
        ) : visual ? (
          <Visual t={t} visual={visual} play={state.plays} />
        ) : (
          <p className="m-auto p-6 text-sm text-subtle">{t.companionMissing}</p>
        )}
      </div>
      {editing || !notes ? null : <LessonNotes t={t.notes} />}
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
  diagram: LessonDiagram;
  busy: boolean;
  onSave: (d: LessonDiagram) => Promise<void>;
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

/** A part's image or document page (fetched through the session; read-only). */
/** `play`: an animation (GIF) restarts whenever it changes; Replay restarts it too (a new URL restarts a GIF). */
export function Visual({ t, visual, play = 0 }: { t: T; visual: PartVisual; play?: number }) {
  const [unit, setUnit] = useState<Unit | null>(null);
  const [failed, setFailed] = useState(false);
  const [replays, setReplays] = useState(0);
  const gif = visual.kind === 'gif';
  const src = gif ? `/api/v1/documents/${visual.documentId}/units/${visual.unit}/image?play=${play}.${replays}` : visualSrc(visual);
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
  const where = unit && !isImageKind(unit.kind) ? ` · ${unit.label ?? `${t.refs.unit[unit.kind]} ${visual.unit}`}` : '';
  return (
    <figure className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex min-h-0 flex-1 items-center justify-center bg-field p-2">
        {unit?.image && !failed ? (
          // data-export-src: same-origin copy for notes/downloads (the shown src may be a cross-origin R2 link the page can't read).
          // eslint-disable-next-line @next/next/no-img-element -- private, session-authenticated page image
          <img src={src} data-export-src={`/api/v1/documents/${visual.documentId}/units/${visual.unit}/image`} alt={visual.caption} className="max-h-full max-w-full object-contain" onError={() => setFailed(true)} />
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
      {gif && unit?.image && !failed ? (
        <Button type="button" variant="ghost" size="xs" onClick={() => setReplays((n) => n + 1)} className="mx-3 mt-1 self-start rounded-full text-ink-muted">
          <RotateCcw aria-hidden="true" />
          {t.replayAnimation}
        </Button>
      ) : null}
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
