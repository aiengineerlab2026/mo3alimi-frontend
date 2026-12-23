'use client';

import { Background, BackgroundVariant, Controls, Handle, MarkerType, Position, ReactFlow, ReactFlowProvider, useNodesInitialized, useNodesState, useReactFlow, type Edge, type Node, type NodeProps } from '@xyflow/react';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import '@xyflow/react/dist/style.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from 'cn';
import type { CompanionHighlight } from './companion-view';
import type { SectionDiagram } from './types';

/**
 * Reading order that follows the arrows: depth-first from each start node, entering a node only once every arrow
 * into it has been read, so chains stay contiguous and a join comes after all of its inputs.
 * Nodes in cycles keep their original order at the end.
 */
export function readingOrder(nodes: readonly { id: string }[], edges: readonly { from: string; to: string }[]): string[] {
  const ids = nodes.map((n) => n.id);
  const next = new Map(ids.map((id) => [id, [] as string[]]));
  const waiting = new Map(ids.map((id) => [id, 0]));
  for (const e of edges) {
    if (!next.has(e.from) || !next.has(e.to) || e.from === e.to) continue;
    next.get(e.from)?.push(e.to);
    waiting.set(e.to, (waiting.get(e.to) ?? 0) + 1);
  }
  const seen = new Set<string>();
  const out: string[] = [];
  const visit = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    out.push(id);
    for (const to of next.get(id) ?? []) {
      const left = (waiting.get(to) ?? 1) - 1;
      waiting.set(to, left);
      if (left === 0) visit(to);
    }
  };
  for (const id of ids) if (!waiting.get(id)) visit(id);
  for (const id of ids) visit(id);
  return out;
}

const COL = 300; // card (176 + badge room) + room for an arrow label
const ROW = 168;
const shortLabel = (s: string) => (s.length > 20 ? `${s.slice(0, 19)}…` : s);

function layout(diagram: SectionDiagram): { nodes: Node<LessonData>[]; edges: Edge[] } {
  const order = readingOrder(diagram.nodes, diagram.edges);
  const rank = new Map(order.map((id, i) => [id, i]));
  const n = order.length;
  const pos = (i: number): { x: number; y: number } => {
    if (diagram.kind === 'timeline') return { x: i * COL, y: 0 };
    if (diagram.kind === 'mindmap') {
      if (i === 0) return { x: 320, y: 220 };
      const a = ((i - 1) / Math.max(1, n - 1)) * Math.PI * 2 - Math.PI / 2;
      return { x: 320 + Math.cos(a) * 300, y: 220 + Math.sin(a) * 200 };
    }
    // Snake rows, so each step sits next to the one before it.
    const cols = n <= 4 ? 2 : 3;
    const row = Math.floor(i / cols);
    const col = row % 2 ? cols - 1 - (i % cols) : i % cols;
    return { x: col * COL, y: row * ROW };
  };
  return {
    nodes: diagram.nodes.map((node) => {
      const i = rank.get(node.id) ?? 0;
      return { id: node.id, type: 'lesson', position: pos(i), data: { label: node.label, description: node.description, n: i + 1 } };
    }),
    edges: diagram.edges.map((e) => ({ id: e.id, source: e.from, target: e.to, label: e.label ? shortLabel(e.label) : undefined })),
  };
}

/**
 * Same row: leave and enter on the facing sides. Different rows: bottom to top, so the arrow runs through the gap
 * between rows instead of behind other cards. Uses the cards' current (possibly dragged) positions.
 */
function sides(a: { x: number; y: number } | undefined, b: { x: number; y: number } | undefined) {
  if (!a || !b) return { sourceHandle: 'bottom', targetHandle: 'top' };
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (Math.abs(dy) < 40) return dx >= 0 ? { sourceHandle: 'right', targetHandle: 'left' } : { sourceHandle: 'left', targetHandle: 'right' };
  return dy >= 0 ? { sourceHandle: 'bottom', targetHandle: 'top' } : { sourceHandle: 'top', targetHandle: 'bottom' };
}

/** Soft card colours, cycled in reading order so neighbouring steps differ (the number carries the order). */
export const NODE_TONES = [
  { card: 'bg-amber-soft', badge: 'bg-amber text-ink' },
  { card: 'bg-brand-soft', badge: 'bg-brand text-white' },
  { card: 'bg-violet-soft', badge: 'bg-violet text-white' },
  { card: 'bg-[#E6F4F5]', badge: 'bg-[#1F8A91] text-white' },
  { card: 'bg-success-soft', badge: 'bg-success text-white' },
] as const;
export const nodeTone = (i: number) => NODE_TONES[i % NODE_TONES.length] ?? NODE_TONES[0];

type LessonData = { label: string; description: string; n: number; active?: boolean };

/** Numbered card: soft tone, number badge on the corner, ring when narrated. */
const SIDES = [
  ['top', Position.Top],
  ['right', Position.Right],
  ['bottom', Position.Bottom],
  ['left', Position.Left],
] as const;
const handle = '!size-1 !min-h-0 !min-w-0 !border-0 !bg-transparent';

function LessonNode({ data }: NodeProps<Node<LessonData>>) {
  const tone = nodeTone(data.n - 1);
  return (
    // The node box includes room for the corner badge, so fitting the view never clips it.
    <div className="relative ps-2.5 pt-2.5">
    <div className={cn('relative flex w-44 cursor-grab flex-col gap-0.5 rounded-2xl px-3 py-2.5 text-start text-ink active:cursor-grabbing', tone.card, data.active && 'outline-2 outline-offset-3 outline-brand')} dir="auto">
      {SIDES.map(([id, side]) => (
        <Handle key={`t-${id}`} id={id} type="target" position={side} className={handle} />
      ))}
      {SIDES.map(([id, side]) => (
        <Handle key={`s-${id}`} id={id} type="source" position={side} className={handle} />
      ))}
      <span className={cn('absolute -start-2.5 -top-2.5 flex size-6 items-center justify-center rounded-full text-[11px] font-semibold ring-3 ring-white dark:ring-panel', tone.badge)}>{data.n}</span>
      <p className="text-[12.5px] font-semibold break-words">{data.label}</p>
      {data.description ? <p className="text-[11px] leading-snug text-ink-muted break-words">{data.description}</p> : null}
    </div>
    </div>
  );
}

const nodeTypes = { lesson: LessonNode };

function Flow({ diagram, highlight, follow, size }: { diagram: SectionDiagram; highlight: CompanionHighlight; follow: boolean; size: string }) {
  const laid = useMemo(() => layout(diagram), [diagram]);
  // Cards can be dragged; a new or edited diagram lays out again.
  const [nodes, setNodes, onNodesChange] = useNodesState(laid.nodes);
  useEffect(() => setNodes(laid.nodes), [laid, setNodes]);
  const activeNodes = new Set(highlight.nodes);
  const activeEdges = new Set(highlight.edges);
  const at = new Map(nodes.map((n) => [n.id, n.position]));
  const shown = nodes.map((n) => ({ ...n, data: { ...n.data, active: activeNodes.has(n.id) } }));
  const edges = laid.edges.map((e) => {
    const on = activeEdges.has(e.id);
    const stroke = on ? 'var(--color-amber)' : '#A3ABBA';
    return {
      ...e,
      ...sides(at.get(e.source), at.get(e.target)),
      type: 'smoothstep',
      animated: on,
      style: { stroke, strokeWidth: 1.8 },
      markerEnd: { type: MarkerType.ArrowClosed, color: stroke, width: 16, height: 16 },
      labelStyle: { fontSize: 10.5, fill: '#4A5468' },
      labelBgStyle: { fill: '#FFFFFF' },
      labelBgPadding: [6, 3] as [number, number],
      labelBgBorderRadius: 6,
    };
  });
  return (
    <ReactFlow
      nodes={shown}
      edges={edges}
      onNodesChange={onNodesChange}
      nodeTypes={nodeTypes}
      minZoom={0.3}
      maxZoom={1.8}
      proOptions={{ hideAttribution: true }}
      nodesDraggable
      nodesConnectable={false}
      elementsSelectable={false}
    >
      <Background variant={BackgroundVariant.Dots} gap={18} size={1.2} color="#DCE2EC" bgColor="#FAFBFD" />
      <Controls showInteractive={false} />
      <Follow highlight={highlight} follow={follow} size={size} layout={laid} />
    </ReactFlow>
  );
}

/**
 * Keeps the right cards in view: the ones the current part talks about (zoomed in, while Follow is on), otherwise
 * the whole diagram. Re-fits once cards are measured and whenever the panel changes size, so nothing is cut off.
 */
function Follow({ highlight, follow, size, layout }: { highlight: CompanionHighlight; follow: boolean; size: string; layout: unknown }) {
  const { fitView } = useReactFlow();
  const ready = useNodesInitialized();
  const key = highlight.nodes.join(',');
  useEffect(() => {
    if (!ready) return;
    const focus = follow && key ? key.split(',') : null;
    void fitView(focus ? { nodes: focus.map((id) => ({ id })), padding: 0.3, maxZoom: 1.3, duration: 320 } : { padding: 0.08, duration: 200 });
  }, [fitView, ready, follow, key, size, layout]);
  return null;
}

/** Same tones as the cards, as SVG fills. */
const CHART_FILLS = ['var(--color-amber)', 'var(--color-brand)', 'var(--color-violet)', '#1F8A91', 'var(--color-success)'];

function Chart({ diagram }: { diagram: SectionDiagram }) {
  const series = diagram.series.filter((s) => s.points.length);
  if (!series.length) return null;
  // One row per label, one bar per series.
  const labels = [...new Set(series.flatMap((s) => s.points.map((p) => p.label)))];
  const rows = labels.map((label) => Object.fromEntries([['label', label], ...series.map((s, si) => [`s${si}`, s.points.find((p) => p.label === label)?.value ?? null])]));
  const single = series.length === 1;
  return (
    <div className="flex h-full min-h-0 flex-col gap-2 p-4" dir="ltr">
      <div className="min-h-0 flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 36, bottom: 4, left: 8 }} barCategoryGap="22%">
            <CartesianGrid horizontal={false} stroke="#E2E6EC" strokeDasharray="3 3" />
            <XAxis type="number" tick={{ fontSize: 11, fill: '#5E6779' }} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="label" width={110} tick={{ fontSize: 12, fill: '#141A26' }} axisLine={false} tickLine={false} />
            <Tooltip cursor={{ fill: 'rgba(36,86,214,.06)' }} contentStyle={{ borderRadius: 12, border: '1px solid #E2E6EC', fontSize: 12 }} />
            {single ? null : <Legend wrapperStyle={{ fontSize: 12 }} />}
            {series.map((s, si) => (
              <Bar key={s.name || si} dataKey={`s${si}`} name={s.name} fill={CHART_FILLS[si % CHART_FILLS.length]} radius={[0, 8, 8, 0]} maxBarSize={28}>
                {single ? rows.map((r, i) => <Cell key={String(r.label)} fill={CHART_FILLS[i % CHART_FILLS.length]} />) : null}
                <LabelList dataKey={`s${si}`} position="right" style={{ fontSize: 11, fill: '#4A5468' }} />
              </Bar>
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      {single && series[0]?.name ? <p className="text-center text-xs text-subtle" dir="auto">{series[0].name}</p> : null}
      {diagram.citedExcerpts.length ? <p className="text-xs text-subtle" dir="auto">{diagram.citedExcerpts.join(' · ')}</p> : null}
    </div>
  );
}

export function DiagramCanvas({ diagram, highlight, follow }: { diagram: SectionDiagram; highlight: CompanionHighlight; follow: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState('');
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => e && setSize(`${Math.round(e.contentRect.width)}x${Math.round(e.contentRect.height)}`));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  if (diagram.kind === 'chart') return <Chart diagram={diagram} />;
  return (
    <div ref={box} className="h-full min-h-64 w-full" dir="ltr">
      <ReactFlowProvider>
        <Flow diagram={diagram} highlight={highlight} follow={follow} size={size} />
      </ReactFlowProvider>
    </div>
  );
}
