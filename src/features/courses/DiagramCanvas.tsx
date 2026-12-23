'use client';

import { Background, Controls, Position, ReactFlow, ReactFlowProvider, useReactFlow, type Edge, type Node } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { useEffect, useMemo } from 'react';
import { cn } from 'cn';
import type { CompanionHighlight } from './companion-view';
import type { SectionDiagram } from './types';

function layout(diagram: SectionDiagram): { nodes: Node[]; edges: Edge[] } {
  const n = diagram.nodes.length;
  const pos = (i: number): { x: number; y: number } => {
    if (diagram.kind === 'timeline') return { x: i * 240, y: 80 };
    if (diagram.kind === 'mindmap') {
      if (i === 0) return { x: 280, y: 160 };
      const a = ((i - 1) / Math.max(1, n - 1)) * Math.PI * 2 - Math.PI / 2;
      return { x: 280 + Math.cos(a) * 220, y: 160 + Math.sin(a) * 140 };
    }
    const cols = n <= 4 ? 2 : 3;
    return { x: (i % cols) * 220, y: Math.floor(i / cols) * 130 };
  };
  return {
    nodes: diagram.nodes.map((node, i) => ({
      id: node.id,
      position: pos(i),
      data: { label: node.label, description: node.description },
      sourcePosition: diagram.kind === 'timeline' ? Position.Right : Position.Bottom,
      targetPosition: diagram.kind === 'timeline' ? Position.Left : Position.Top,
      style: {
        borderRadius: 12,
        borderWidth: 1.5,
        padding: 0,
        fontSize: 13,
        width: 180,
      },
    })) as Node[],
    edges: diagram.edges.map((e) => ({
      id: e.id,
      source: e.from,
      target: e.to,
      label: e.label || undefined,
      animated: false,
    })),
  };
}

function LessonNode({ data, selected }: { data: { label: string; description: string; active?: boolean }; selected?: boolean }) {
  return (
    <div
      className={cn(
        'rounded-xl border border-line bg-white px-3 py-2 text-start shadow-card dark:bg-panel',
        (data.active || selected) && 'border-brand ring-2 ring-brand/40',
      )}
      dir="auto"
    >
      <p className="text-sm font-medium break-words">{data.label}</p>
      {data.description ? <p className="mt-0.5 text-xs text-subtle break-words">{data.description}</p> : null}
    </div>
  );
}

const nodeTypes = { lesson: LessonNode };

function Flow({ diagram, highlight, follow }: { diagram: SectionDiagram; highlight: CompanionHighlight; follow: boolean }) {
  const laid = useMemo(() => layout(diagram), [diagram]);
  const activeNodes = new Set(highlight.nodes);
  const activeEdges = new Set(highlight.edges);
  const nodes = laid.nodes.map((n) => ({
    ...n,
    type: 'lesson',
    data: { ...n.data, active: activeNodes.has(n.id) },
    selected: activeNodes.has(n.id),
  }));
  const edges = laid.edges.map((e) => ({
    ...e,
    animated: activeEdges.has(e.id),
    style: activeEdges.has(e.id) ? { stroke: 'var(--color-primary)', strokeWidth: 2 } : undefined,
  }));
  return (
    <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} fitView minZoom={0.4} maxZoom={1.8} proOptions={{ hideAttribution: true }} nodesDraggable={false} nodesConnectable={false} elementsSelectable={false}>
      <Background />
      <Controls showInteractive={false} />
      <Follow highlight={highlight} follow={follow} />
    </ReactFlow>
  );
}

function Follow({ highlight, follow }: { highlight: CompanionHighlight; follow: boolean }) {
  const { fitView } = useReactFlow();
  const key = highlight.nodes.join(',');
  useEffect(() => {
    if (!follow || !highlight.nodes.length) return;
    void fitView({ nodes: highlight.nodes.map((id) => ({ id })), padding: 0.45, duration: 280 });
  }, [fitView, follow, key, highlight.nodes]);
  return null;
}

function Chart({ diagram }: { diagram: SectionDiagram }) {
  const series = diagram.series[0];
  if (!series?.points.length) return null;
  const max = Math.max(...series.points.map((p) => Math.abs(p.value)), 1);
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-auto p-4" dir="auto">
      <p className="text-sm font-medium">{series.name}</p>
      <ul className="flex flex-col gap-2">
        {series.points.map((p) => (
          <li key={p.label} className="flex flex-col gap-1">
            <div className="flex justify-between text-xs text-subtle">
              <span>{p.label}</span>
              <span>{p.value}</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-line-soft">
              <div className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, (Math.abs(p.value) / max) * 100)}%` }} />
            </div>
          </li>
        ))}
      </ul>
      {diagram.citedExcerpts.length ? <p className="text-xs text-subtle">{diagram.citedExcerpts.join(' · ')}</p> : null}
    </div>
  );
}

export function DiagramCanvas({ diagram, highlight, follow }: { diagram: SectionDiagram; highlight: CompanionHighlight; follow: boolean }) {
  if (diagram.kind === 'chart') return <Chart diagram={diagram} />;
  return (
    <div className="h-full min-h-64 w-full" dir="ltr">
      <ReactFlowProvider>
        <Flow diagram={diagram} highlight={highlight} follow={follow} />
      </ReactFlowProvider>
    </div>
  );
}
