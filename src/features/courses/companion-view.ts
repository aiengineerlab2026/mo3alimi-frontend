'use client';

import { useSyncExternalStore } from 'react';
import { isImageKind, type DiagramCue, type DiagramFocus, type MaterialView, type PartVisual, type LessonDiagram } from './types';

export interface CompanionHighlight {
  nodes: string[];
  edges: string[];
}

export interface CompanionState {
  diagrams: LessonDiagram[];
  diagramId: string | null;
  highlight: CompanionHighlight;
  visuals: PartVisual[];
  view: MaterialView;
  follow: boolean;
  /** The cards the current part or message is about: the zoom target while nothing is highlighted. */
  focusNodes?: string[];
  /**
   * Progressive mode (lessons): the elements explained so far; the rest of the diagram is dimmed. Grows as
   * narration highlights more, carries over between parts that share the diagram, restarts on another diagram.
   * null = everything is shown (the builder).
   */
  revealed: CompanionHighlight | null;
  /** Counts each time a different visual comes on screen: an animation restarts with its part's narration. */
  plays?: number;
  /** Builder: a part's title card, shown before its image/page (or while one is generated). */
  card?: PartCard | null;
  /** Lessons: a picture the tutor drew for one reply, shown until other material is shown. */
  picture?: CompanionPicture | null;
  /** A part video to watch (lessons): shown instead of the other material while set. */
  video?: CompanionVideo | null;
}

export interface PartCard {
  title: string;
  status: 'title' | 'generating' | 'failed';
}

export interface CompanionPicture {
  /** The tutor message it illustrates. */
  id: string;
  /** Object URL once drawn. */
  src: string | null;
  status: 'loading' | 'ready' | 'failed';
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

export function pickAutoView(diagram: LessonDiagram | undefined, visuals: readonly PartVisual[]): MaterialView {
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

/** Keep lesson diagrams in the panel when nothing is playing. */
export function primeCompanion(diagrams: LessonDiagram[]) {
  if (!diagrams.length) {
    // A lesson's visuals or video stay, and so does a playing part without material (the panel shows its
    // placeholder). Only a panel still showing diagrams the lesson no longer has is cleared.
    if (current?.visuals.length || current?.video) {
      current = { ...current, diagrams: [] };
      emit();
    } else if (current?.diagrams.length) {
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

export function playCompanion(opts: { diagrams: LessonDiagram[]; focus: DiagramFocus | null; visuals: readonly PartVisual[]; highlight: CompanionHighlight; progressive?: boolean }) {
  const fromFocus = opts.focus ? opts.diagrams.find((d) => d.id === opts.focus?.diagramId) : undefined;
  const keepPrev = !opts.focus && !opts.visuals.length ? opts.diagrams.find((d) => d.id === current?.diagramId) : undefined;
  const diagram = fromFocus ?? keepPrev;
  const sameDiagram = !!diagram && current?.diagramId === diagram.id;
  current = {
    diagrams: opts.diagrams,
    diagramId: diagram?.id ?? null,
    highlight: opts.highlight,
    visuals: [...opts.visuals],
    view: pickAutoView(diagram, opts.visuals),
    follow: current?.follow ?? true,
    // Same diagram without a mapping of its own (e.g. "Is that clear?"): stay zoomed on the part's cards.
    focusNodes: fromFocus ? opts.focus?.nodes ?? [] : sameDiagram ? (current?.focusNodes ?? []) : [],
    revealed: opts.progressive ? (sameDiagram && current?.revealed ? union(current.revealed, opts.highlight) : opts.highlight) : null,
    video: current?.video ?? null,
    plays: (current?.plays ?? 0) + (opts.visuals[0] && !sameVisual(current?.visuals[0], opts.visuals[0]) ? 1 : 0),
  };
  emit();
}

const sameVisual = (a: PartVisual | undefined, b: PartVisual) => !!a && a.documentId === b.documentId && a.unit === b.unit;

export function setCompanionVideo(video: CompanionVideo | null) {
  if (!current && !video) return;
  // Same video: keep the element and its playback (callers pass a stable handler).
  if ((current?.video?.id ?? null) === (video?.id ?? null)) return;
  current = current
    ? { ...current, video }
    : { diagrams: [], diagramId: null, highlight: { nodes: [], edges: [] }, visuals: [], view: 'chat', follow: true, revealed: null, video };
  emit();
}

export function endCompanionNarration() {
  if (!current) return;
  current = { ...current, highlight: { nodes: [], edges: [] } };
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

/** Part with both a chart and an image/page: switch the panel from the chart to the image/page (kept until the next part). */
export function showCompanionVisual() {
  if (!current?.visuals.length) return;
  const view = pickAutoView(undefined, current.visuals);
  if (current.view === view) return;
  current = { ...current, view };
  emit();
}


/** Builder: show a part's title card in the panel (kept until other material is shown). */
export function showCompanionCard(card: PartCard) {
  current = { ...(current ?? { diagrams: [], diagramId: null, highlight: { nodes: [], edges: [] }, visuals: [], view: 'chat', follow: true, revealed: null }), card, video: null };
  emit();
}

/** Lessons: show (or update, if still shown) the picture for a tutor reply. */
export function showCompanionPicture(picture: CompanionPicture, onlyUpdate = false) {
  if (onlyUpdate && current?.picture?.id !== picture.id) return;
  current = { ...(current ?? { diagrams: [], diagramId: null, highlight: { nodes: [], edges: [] }, visuals: [], view: 'chat', follow: true, revealed: null }), picture, card: null };
  emit();
}

/** True while the panel shows an image or a page (not a chart or the chat placeholder). */
export function companionShowsVisual() {
  return !!current?.picture || current?.view === 'image' || current?.view === 'page';
}
