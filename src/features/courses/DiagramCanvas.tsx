'use client';

import { Background, BackgroundVariant, Controls, Handle, MarkerType, Position, ReactFlow, ReactFlowProvider, useNodesInitialized, useNodesState, useReactFlow, ViewportPortal, type Edge, type Node, type NodeProps } from '@xyflow/react';
import { BookOpen, Brain, ChartColumn, CircleCheck, Clock, Cloud, Code, Cog, Cpu, Database, FileText, Flag, Globe, Layers, Lightbulb, Lock, LogIn, MessageSquare, Search, Settings, Split, StickyNote, TriangleAlert, User, type LucideIcon } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, LabelList, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import '@xyflow/react/dist/style.css';
import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { cn } from 'cn';
import type { CompanionHighlight } from './companion-view';
import { groupBox, layoutDiagram, type Box, type Direction } from './diagram-layout';
import type { NodeIcon, NodeType, SectionDiagram } from './types';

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

const shortLabel = (s: string) => (s.length > 20 ? `${s.slice(0, 19)}…` : s);
/** Kinds whose order matters: only these number their cards. */
const SEQUENTIAL = new Set(['flowchart', 'timeline']);

function layout(diagram: SectionDiagram, aspect: number): { nodes: Node<LessonData>[]; edges: Edge[]; boxes: Map<string, Box>; direction: Direction } {
  const laid = layoutDiagram(diagram, aspect);
  const order = readingOrder(diagram.nodes, diagram.edges);
  const rank = new Map(order.map((id, i) => [id, i]));
  const numbered = SEQUENTIAL.has(diagram.kind);
  return {
    boxes: laid.nodes,
    direction: laid.direction,
    nodes: diagram.nodes.map((node) => {
      const b = laid.nodes.get(node.id);
      return {
        id: node.id,
        type: 'lesson',
        position: { x: b?.x ?? 0, y: b?.y ?? 0 },
        zIndex: 1,
        data: { label: node.label, description: node.description, type: node.type, icon: node.icon, n: numbered ? (rank.get(node.id) ?? 0) + 1 : null },
      };
    }),
    edges: diagram.edges.map((e) => ({ id: e.id, source: e.from, target: e.to, label: e.label ? shortLabel(e.label) : undefined })),
  };
}

/**
 * Arrows follow the layout's flow (down, or across) and only turn sideways between cards on the same rank, so they
 * run through the gaps between ranks instead of behind other cards. Uses current (possibly dragged) positions.
 */
function sides(a: { x: number; y: number } | undefined, b: { x: number; y: number } | undefined, direction: Direction) {
  if (!a || !b) return { sourceHandle: 'bottom', targetHandle: 'top' };
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const across = direction === 'LR' ? Math.abs(dx) >= 60 : Math.abs(dy) < 40;
  if (across) return dx >= 0 ? { sourceHandle: 'right', targetHandle: 'left' } : { sourceHandle: 'left', targetHandle: 'right' };
  return dy >= 0 ? { sourceHandle: 'bottom', targetHandle: 'top' } : { sourceHandle: 'top', targetHandle: 'bottom' };
}

const TEAL = { card: 'bg-[#E6F4F5]', badge: 'bg-[#1F8A91] text-white' };
const NEUTRAL = { card: 'bg-line-soft', badge: 'bg-ink-muted text-white' };
/** Colour carries meaning: the same kind of element always looks the same, wherever it sits. */
export const TYPE_TONES: Record<NodeType, { card: string; badge: string }> = {
  input: { card: 'bg-brand-soft', badge: 'bg-brand text-white' },
  process: { card: 'bg-violet-soft', badge: 'bg-violet text-white' },
  database: TEAL,
  decision: { card: 'bg-amber-soft', badge: 'bg-amber text-ink' },
  output: { card: 'bg-success-soft', badge: 'bg-success text-white' },
  model: { card: 'bg-violet-soft', badge: 'bg-violet text-white' },
  actor: { card: 'bg-brand-soft', badge: 'bg-brand text-white' },
  concept: TEAL,
  note: NEUTRAL,
};

const ICONS: Record<NodeIcon, LucideIcon> = {
  file: FileText, database: Database, cpu: Cpu, brain: Brain, user: User, search: Search, message: MessageSquare, settings: Settings, cloud: Cloud,
  lock: Lock, book: BookOpen, chart: ChartColumn, check: CircleCheck, alert: TriangleAlert, clock: Clock, layers: Layers, globe: Globe, code: Code,
};
const TYPE_ICONS: Record<NodeType, LucideIcon> = { input: LogIn, process: Cog, database: Database, decision: Split, output: Flag, model: Brain, actor: User, concept: Lightbulb, note: StickyNote };

type LessonData = { label: string; description: string; type: NodeType; icon: NodeIcon | null; n: number | null; active?: boolean; dim?: boolean };

const SIDES = [
  ['top', Position.Top],
  ['right', Position.Right],
  ['bottom', Position.Bottom],
  ['left', Position.Left],
] as const;
const handle = '!size-1 !min-h-0 !min-w-0 !border-0 !bg-transparent';

/** Card toned by its type, with its icon (or its step number in sequences) on the corner; ring when narrated, faded until explained. */
function LessonNode({ data }: NodeProps<Node<LessonData>>) {
  const tone = TYPE_TONES[data.type] ?? TYPE_TONES.process;
  const Glyph = data.icon ? ICONS[data.icon] : TYPE_ICONS[data.type];
  return (
    // The node box includes room for the corner badge, so fitting the view never clips it.
    <div className={cn('relative ps-2.5 pt-2.5 transition-opacity duration-300', data.dim && 'opacity-30')}>
      <div className={cn('relative flex w-44 cursor-grab flex-col gap-0.5 rounded-2xl px-3 py-2.5 text-start text-ink active:cursor-grabbing', tone.card, data.type === 'decision' && 'border border-dashed border-amber', data.active && 'outline-2 outline-offset-3 outline-brand')} dir="auto">
        {SIDES.map(([id, side]) => (
          <Handle key={`t-${id}`} id={id} type="target" position={side} className={handle} />
        ))}
        {SIDES.map(([id, side]) => (
          <Handle key={`s-${id}`} id={id} type="source" position={side} className={handle} />
        ))}
        <span className={cn('absolute -start-2.5 -top-2.5 flex size-6 items-center justify-center rounded-full text-[11px] font-semibold ring-3 ring-white dark:ring-panel', tone.badge)}>
          {data.n ?? (Glyph ? <Glyph className="size-3.5" aria-hidden="true" /> : null)}
        </span>
        <p className="text-[12.5px] font-semibold break-words">{data.label}</p>
        {data.description ? <p className="text-[11px] leading-snug text-ink-muted break-words">{data.description}</p> : null}
      </div>
    </div>
  );
}

/** A labelled region behind the cards of one group (a layer or a swimlane), in flow coordinates. */
function Region({ label, box, dim }: { label: string; box: Box; dim: boolean }) {
  return (
    <div
      className={cn('pointer-events-none absolute rounded-3xl border border-dashed border-line bg-white/50 transition-opacity dark:bg-panel/40', dim && 'opacity-40')}
      style={{ transform: `translate(${box.x}px, ${box.y}px)`, width: box.width, height: box.height }}
    >
      <p className="px-4 pt-2 text-[11px] font-semibold tracking-wide text-ink-muted uppercase" dir="auto">
        {label}
      </p>
    </div>
  );
}

const nodeTypes = { lesson: LessonNode };
/** Bucketed so small resizes don't lay the diagram out again (and undo the learner's drags). */
const aspectBucket = (size: string) => {
  const [w, h] = size.split('x').map(Number);
  const a = w && h ? w / h : 1.6;
  return a > 1.3 ? 1.8 : a < 0.8 ? 0.6 : 1;
};

function Flow({ diagram, highlight, revealed, follow, size }: { diagram: SectionDiagram; highlight: CompanionHighlight; revealed: CompanionHighlight | null; follow: boolean; size: string }) {
  const aspect = aspectBucket(size);
  const laid = useMemo(() => layout(diagram, aspect), [diagram, aspect]);
  // Cards can be dragged; a new or edited diagram lays out again.
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>(laid.nodes);
  useEffect(() => setNodes(laid.nodes), [laid, setNodes]);
  const activeNodes = new Set(highlight.nodes);
  const activeEdges = new Set(highlight.edges);
  const seenNodes = revealed ? new Set([...revealed.nodes, ...highlight.nodes]) : null;
  const seenEdges = new Set(revealed?.edges ?? []);
  const at = new Map(nodes.map((n) => [n.id, n.position]));
  const shown: Node[] = nodes.map((n) => ({ ...n, data: { ...n.data, active: activeNodes.has(n.id), dim: !!seenNodes && !seenNodes.has(n.id) } }));
  // Group regions follow their cards (also when dragged).
  const groups = new Map<string, Box[]>();
  for (const node of diagram.nodes) {
    const p = at.get(node.id);
    const b = laid.boxes.get(node.id);
    if (node.group && p && b) groups.set(node.group, [...(groups.get(node.group) ?? []), { ...b, x: p.x, y: p.y }]);
  }
  // Drawn in the viewport, not as nodes: they never block "nodes measured", so fitting the view still works.
  const regions = [...groups].flatMap(([label, members]) => {
    const box = groupBox(members);
    return box ? [{ label, box, dim: !!seenNodes && !diagram.nodes.some((n) => n.group === label && seenNodes.has(n.id)) }] : [];
  });
  const edges = laid.edges.map((e) => {
    const on = activeEdges.has(e.id);
    // An arrow is explained once it is narrated, or once both of its ends are.
    const dim = !!seenNodes && !on && !seenEdges.has(e.id) && !(seenNodes.has(e.source) && seenNodes.has(e.target));
    const stroke = on ? 'var(--color-amber)' : '#A3ABBA';
    return {
      ...e,
      ...sides(at.get(e.source), at.get(e.target), laid.direction),
      type: 'smoothstep',
      animated: on,
      zIndex: 1,
      style: { stroke, strokeWidth: 1.8, opacity: dim ? 0.25 : 1, transition: 'opacity .3s' },
      markerEnd: { type: MarkerType.ArrowClosed, color: stroke, width: 16, height: 16 },
      labelStyle: { fontSize: 10.5, fill: '#4A5468', opacity: dim ? 0.3 : 1 },
      labelBgStyle: { fill: '#FFFFFF', opacity: dim ? 0.3 : 1 },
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
      <ViewportPortal>
        {regions.map((r) => (
          <Region key={r.label} {...r} />
        ))}
      </ViewportPortal>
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
    // Next frame: a new layout's positions reach the flow one render after it is computed.
    const id = requestAnimationFrame(() => void fitView(focus ? { nodes: focus.map((n) => ({ id: n })), padding: '8%', maxZoom: 1.3, duration: 320 } : { padding: '4%', duration: 200 }));
    return () => cancelAnimationFrame(id);
  }, [fitView, ready, follow, key, size, layout]);
  return null;
}

/** Same tones as the cards, as SVG fills. */
const CHART_FILLS = ['var(--color-amber)', 'var(--color-brand)', 'var(--color-violet)', '#1F8A91', 'var(--color-success)'];

const AXIS = { fontSize: 11, fill: '#5E6779' };
const TIP = { borderRadius: 12, border: '1px solid #E2E6EC', fontSize: 12 };

/** The chart type the generator picked: bars compare, lines/areas show change over an ordered axis, a pie shows parts of a whole. */
function Chart({ diagram }: { diagram: SectionDiagram }) {
  const series = diagram.series.filter((s) => s.points.length);
  if (!series.length) return null;
  const labels = [...new Set(series.flatMap((s) => s.points.map((p) => p.label)))];
  const rows = labels.map((label) => Object.fromEntries([['label', label], ...series.map((s, si) => [`s${si}`, s.points.find((p) => p.label === label)?.value ?? null])]));
  const single = series.length === 1;
  const fill = (i: number) => CHART_FILLS[i % CHART_FILLS.length];
  // A pie needs one series of non-negative parts; anything else falls back to bars.
  const type = diagram.chartType === 'pie' && (!single || series[0]?.points.some((p) => p.value < 0)) ? 'bar' : diagram.chartType;
  let chart: ReactElement;
  if (type === 'pie') {
    chart = (
      <PieChart>
        <Tooltip contentStyle={TIP} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Pie data={rows} dataKey="s0" nameKey="label" innerRadius="45%" outerRadius="80%" paddingAngle={2} label={{ fontSize: 11, fill: '#4A5468' }}>
          {rows.map((r, i) => (
            <Cell key={String(r.label)} fill={fill(i)} />
          ))}
        </Pie>
      </PieChart>
    );
  } else if (type === 'line' || type === 'area') {
    const Shape = type === 'line' ? Line : Area;
    const Frame = type === 'line' ? LineChart : AreaChart;
    chart = (
      <Frame data={rows} margin={{ top: 12, right: 20, bottom: 4, left: 0 }}>
        <CartesianGrid vertical={false} stroke="#E2E6EC" strokeDasharray="3 3" />
        <XAxis dataKey="label" tick={AXIS} axisLine={false} tickLine={false} interval="preserveStartEnd" />
        <YAxis tick={AXIS} axisLine={false} tickLine={false} width={44} />
        <Tooltip contentStyle={TIP} />
        {single ? null : <Legend wrapperStyle={{ fontSize: 12 }} />}
        {series.map((s, si) => (
          <Shape key={s.name || si} type="monotone" dataKey={`s${si}`} name={s.name} stroke={fill(si)} fill={fill(si)} fillOpacity={0.18} strokeWidth={2.2} dot={{ r: 3 }} connectNulls />
        ))}
      </Frame>
    );
  } else {
    chart = (
      <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 36, bottom: 4, left: 8 }} barCategoryGap="22%">
        <CartesianGrid horizontal={false} stroke="#E2E6EC" strokeDasharray="3 3" />
        <XAxis type="number" tick={AXIS} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey="label" width={110} tick={{ fontSize: 12, fill: '#141A26' }} axisLine={false} tickLine={false} />
        <Tooltip cursor={{ fill: 'rgba(36,86,214,.06)' }} contentStyle={TIP} />
        {single ? null : <Legend wrapperStyle={{ fontSize: 12 }} />}
        {series.map((s, si) => (
          <Bar key={s.name || si} dataKey={`s${si}`} name={s.name} fill={fill(si)} radius={[0, 8, 8, 0]} maxBarSize={28}>
            {single ? rows.map((r, i) => <Cell key={String(r.label)} fill={fill(i)} />) : null}
            <LabelList dataKey={`s${si}`} position="right" style={{ fontSize: 11, fill: '#4A5468' }} />
          </Bar>
        ))}
      </BarChart>
    );
  }
  return (
    <div className="flex h-full min-h-0 flex-col gap-2 p-4" dir="ltr">
      <div className="min-h-0 flex-1">
        <ResponsiveContainer width="100%" height="100%">
          {chart}
        </ResponsiveContainer>
      </div>
      {single && series[0]?.name ? <p className="text-center text-xs text-subtle" dir="auto">{series[0].name}</p> : null}
      {diagram.citedExcerpts.length ? <p className="text-xs text-subtle" dir="auto">{diagram.citedExcerpts.join(' · ')}</p> : null}
    </div>
  );
}

export function DiagramCanvas({ diagram, highlight, revealed = null, follow }: { diagram: SectionDiagram; highlight: CompanionHighlight; revealed?: CompanionHighlight | null; follow: boolean }) {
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
    <div ref={box} className="h-full min-h-64 w-full [&_.react-flow\_\_viewport-portal]:-z-10" dir="ltr">
      <ReactFlowProvider>
        <Flow diagram={diagram} highlight={highlight} revealed={revealed} follow={follow} size={size} />
      </ReactFlowProvider>
    </div>
  );
}
