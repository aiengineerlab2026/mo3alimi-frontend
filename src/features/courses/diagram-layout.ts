import dagre from '@dagrejs/dagre';
import type { SectionDiagram } from './types';

export type Direction = 'LR' | 'TB';
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface DiagramLayout {
  direction: Direction;
  /** Top-left corner and size of each node card. */
  nodes: Map<string, Box>;
  width: number;
  height: number;
}

export const CARD_W = 186; // card (176) + room for the corner badge
const PAD = 10;

/** Rough card height from its text, so cards never overlap once rendered (the card wraps at ~22 chars a line). */
export function cardHeight(label: string, description: string) {
  const lines = (s: string, per: number) => (s ? Math.ceil(s.length / per) : 0);
  return PAD + 20 + lines(label, 22) * 17 + lines(description, 28) * 15;
}

function run(diagram: SectionDiagram, direction: Direction): DiagramLayout {
  const g = new dagre.graphlib.Graph({ multigraph: true, compound: true });
  const labelled = diagram.edges.some((e) => e.label);
  g.setGraph({ rankdir: direction, nodesep: direction === 'LR' ? 28 : 36, ranksep: labelled ? 84 : 56, marginx: 8, marginy: 8 });
  g.setDefaultEdgeLabel(() => ({}));
  for (const n of diagram.nodes) {
    g.setNode(n.id, { width: CARD_W, height: cardHeight(n.label, n.description) });
    // Grouped cards (a layer, a swimlane) are laid out together, inside one cluster.
    if (n.group) {
      g.setNode(`group:${n.group}`, { paddingTop: 34 });
      g.setParent(n.id, `group:${n.group}`);
    }
  }
  const ids = new Set(diagram.nodes.map((n) => n.id));
  for (const e of diagram.edges) {
    if (!ids.has(e.from) || !ids.has(e.to) || e.from === e.to) continue;
    // Room for the arrow's label between ranks.
    const text = e.label.slice(0, 20);
    g.setEdge(e.from, e.to, text ? { width: text.length * 6 + 14, height: 20, labelpos: 'c' } : {}, e.id);
  }
  dagre.layout(g);
  const nodes = new Map<string, Box>();
  let width = 0;
  let height = 0;
  for (const n of diagram.nodes) {
    const v = g.node(n.id);
    const box = { x: v.x - v.width / 2, y: v.y - v.height / 2, width: v.width, height: v.height };
    nodes.set(n.id, box);
    width = Math.max(width, box.x + box.width);
    height = Math.max(height, box.y + box.height);
  }
  return { direction, nodes, width, height };
}

/**
 * Graph-aware layout (Dagre: layered, few crossings, no overlaps). Timelines run left to right; anything else takes
 * whichever direction fills the panel best (largest zoom at which the whole diagram fits `aspect` = width / height).
 */
export function layoutDiagram(diagram: SectionDiagram, aspect = 1.6): DiagramLayout {
  if (diagram.kind === 'timeline') return run(diagram, 'LR');
  const fit = (l: DiagramLayout) => Math.min(aspect / Math.max(1, l.width), 1 / Math.max(1, l.height));
  const tb = run(diagram, 'TB');
  const lr = run(diagram, 'LR');
  // Ties go to top-down, which reads naturally for decisions and hierarchies.
  return fit(lr) > fit(tb) * 1.05 ? lr : tb;
}

/** Bounding box (with padding for the title) around a group's cards at their current positions. */
export function groupBox(members: readonly Box[], pad = 18, title = 22): Box | null {
  if (!members.length) return null;
  const x = Math.min(...members.map((b) => b.x)) - pad;
  const y = Math.min(...members.map((b) => b.y)) - pad - title;
  const r = Math.max(...members.map((b) => b.x + b.width)) + pad;
  const b = Math.max(...members.map((m) => m.y + m.height)) + pad;
  return { x, y, width: r - x, height: b - y };
}
