import type { CompanionHighlight } from './companion-view';
import type { DiagramFocus, LearningSession, PartVisual } from './types';

type Msg = LearningSession['messages'][number];
type Cue = { at: number; nodes: string[]; edges: string[] };

export interface Segment {
  /** Offset of this segment in the message text. */
  start: number;
  text: string;
  /** What to highlight when this segment starts being spoken; null keeps the current highlight. */
  highlight: CompanionHighlight | null;
}

/** Splits a message where its cues start, so each piece is spoken with exactly the elements it talks about. */
export function splitAtCues(text: string, cues: readonly Cue[] | undefined): Segment[] {
  const at = [...(cues ?? [])].filter((c) => c.at > 0 && c.at < text.length).sort((a, b) => a.at - b.at);
  const first = cues?.find((c) => c.at === 0);
  const out: Segment[] = [];
  let start = 0;
  let highlight: CompanionHighlight | null = first ? { nodes: first.nodes, edges: first.edges } : null;
  for (const c of at) {
    if (c.at > start) out.push({ start, text: text.slice(start, c.at), highlight });
    start = c.at;
    highlight = { nodes: c.nodes, edges: c.edges };
  }
  out.push({ start, text: text.slice(start), highlight });
  return out.filter((s) => s.text.trim());
}

/**
 * Material to show while a message is read. A message carries its own diagram mapping; the current part's
 * images/pages only go with messages about the current part, so feedback on the previous part never shows the
 * next part's material. null = leave the panel as it is (e.g. a message about an earlier part with no mapping).
 */
export function materialFor(m: Msg, s: LearningSession, speaking: boolean): { focus: DiagramFocus | null; visuals: PartVisual[]; highlight: CompanionHighlight } | null {
  const part = s.part;
  const current = !!part && m.sectionId === s.section.id && m.partIndex === part.index;
  const h = m.highlights ?? (current ? part.diagramFocus : null);
  if (!h) return current ? { focus: null, visuals: part.visuals, highlight: { nodes: [], edges: [] } } : null;
  // Narrated with cues: start empty and let each segment light up its elements as it is spoken.
  const highlight = speaking && h.cues.length ? { nodes: [], edges: [] } : { nodes: h.nodes, edges: h.edges };
  return {
    focus: h.diagramId ? { diagramId: h.diagramId, nodes: h.nodes, edges: h.edges, cues: [] } : null,
    visuals: current ? part.visuals : [],
    highlight,
  };
}

/** Runs `fn` the first time the returned function is called; later calls do nothing. */
export function once(fn: () => void): () => void {
  let done = false;
  return () => {
    if (done) return;
    done = true;
    fn();
  };
}
