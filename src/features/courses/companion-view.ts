'use client';

import { useSyncExternalStore } from 'react';
import { isImageKind, type DiagramCue, type DiagramFocus, type MaterialView, type PartVisual, type SectionDiagram } from './types';

export interface CompanionHighlight {
  nodes: string[];
  edges: string[];
}

export interface CompanionState {
  diagrams: SectionDiagram[];
  diagramId: string | null;
  highlight: CompanionHighlight;
  visuals: PartVisual[];
  view: MaterialView;
  autoView: MaterialView;
  override: boolean;
  follow: boolean;
  /**
   * Progressive mode (lessons): the elements explained so far; the rest of the diagram is dimmed. Grows as
   * narration highlights more, carries over between parts that share the diagram, restarts on another diagram.
   * null = everything is shown (the builder).
   */
  revealed: CompanionHighlight | null;
  /** A part video to watch (lessons): shown instead of the other material while set. */
  video?: CompanionVideo | null;
}

export type VideoEvent = 'play' | 'pause' | 'progress' | 'ended' | 'failed';
export interface CompanionVideo {
  id: string;
  hasCaptions: boolean;
  /** Resume position, seconds. */
  position: number;
  onEvent: (event: VideoEvent, position: number, duration: number) => void;
}

const union = (a: CompanionHighlight, b: CompanionHighlight): CompanionHighlight => ({ nodes: [...new Set([...a.nodes, ...b.nodes])], edges: [...new Set([...a.edges, ...b.edges])] });

let current: CompanionState | null = null;
const listeners = new Set<() => void>();
const emit = () => {
  for (const l of listeners) l();
};

export function pickAutoView(diagram: SectionDiagram | undefined, visuals: readonly PartVisual[]): MaterialView {
  if (diagram) return 'diagram';
  const v = visuals[0];
  if (!v) return 'chat';
  return isImageKind(v.kind) ? 'image' : 'page';
}

export function cueAt(cues: readonly DiagramCue[] | undefined, chars: number, fallback: CompanionHighlight): CompanionHighlight {
  if (!cues?.length) return fallback;
  let best = fallback;
  let at = -1;
  for (const c of cues) {
    if (c.at <= chars && c.at >= at) {
      at = c.at;
      best = { nodes: c.nodes, edges: c.edges };
    }
  }
  return best;
}

export function setCompanion(next: CompanionState | null) {
  current = next;
  emit();
}

/** Keep section diagrams in the panel when nothing is playing. */
export function primeCompanion(diagrams: SectionDiagram[]) {
  if (!diagrams.length) {
    // A lesson's visuals or video stay; only an idle panel is cleared.
    if (current?.visuals.length || current?.video) {
      current = { ...current, diagrams: [] };
      emit();
    } else if (current) {
      current = null;
      emit();
    }
    return;
  }
  const first = diagrams[0];
  if (!current) {
    current = {
      diagrams,
      diagramId: first?.id ?? null,
      highlight: { nodes: [], edges: [] },
      visuals: [],
      view: first ? 'diagram' : 'chat',
      autoView: first ? 'diagram' : 'chat',
      override: false,
      follow: true,
      revealed: null,
    };
    emit();
    return;
  }
  const keepId = current.diagramId && diagrams.some((d) => d.id === current!.diagramId) ? current.diagramId : (first?.id ?? null);
  current = { ...current, diagrams, diagramId: keepId };
  emit();
}

export function playCompanion(opts: { diagrams: SectionDiagram[]; focus: DiagramFocus | null; visuals: readonly PartVisual[]; highlight: CompanionHighlight; progressive?: boolean }) {
  const fromFocus = opts.focus ? opts.diagrams.find((d) => d.id === opts.focus?.diagramId) : undefined;
  const keepPrev = !opts.focus && !opts.visuals.length ? opts.diagrams.find((d) => d.id === current?.diagramId) : undefined;
  const diagram = fromFocus ?? keepPrev;
  const autoView = pickAutoView(diagram, opts.visuals);
  const sameDiagram = !!diagram && current?.diagramId === diagram.id;
  current = {
    diagrams: opts.diagrams,
    diagramId: diagram?.id ?? null,
    highlight: opts.highlight,
    visuals: [...opts.visuals],
    autoView,
    view: current?.override && sameDiagram ? current.view : autoView,
    override: !!(current?.override && sameDiagram),
    follow: current?.follow ?? true,
    revealed: opts.progressive ? (sameDiagram && current?.revealed ? union(current.revealed, opts.highlight) : opts.highlight) : null,
    video: current?.video ?? null,
  };
  emit();
}

export function setCompanionVideo(video: CompanionVideo | null) {
  if (!current && !video) return;
  // Same video: keep the element and its playback (callers pass a stable handler).
  if ((current?.video?.id ?? null) === (video?.id ?? null)) return;
  current = current
    ? { ...current, video }
    : { diagrams: [], diagramId: null, highlight: { nodes: [], edges: [] }, visuals: [], view: 'chat', autoView: 'chat', override: false, follow: true, revealed: null, video };
  emit();
}

export function endCompanionNarration() {
  if (!current) return;
  current = { ...current, highlight: { nodes: [], edges: [] } };
  emit();
}

export function setCompanionView(view: MaterialView | 'auto') {
  if (!current) return;
  current = view === 'auto' ? { ...current, view: current.autoView, override: false } : { ...current, view, override: true };
  emit();
}

export function setCompanionFollow(follow: boolean) {
  if (!current) return;
  current = { ...current, follow };
  emit();
}

export function setCompanionHighlight(highlight: CompanionHighlight) {
  if (!current) return;
  if (current.highlight.nodes.join('\0') === highlight.nodes.join('\0') && current.highlight.edges.join('\0') === highlight.edges.join('\0')) return;
  current = { ...current, highlight, revealed: current.revealed && union(current.revealed, highlight) };
  emit();
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

export const getCompanion = () => current;
export const useCompanion = () => useSyncExternalStore(subscribe, getCompanion, () => null);
