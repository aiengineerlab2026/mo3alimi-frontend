import { describe, expect, it } from 'vitest';
import { cueAt, pickAutoView } from './companion-view';
import type { PartVisual, SectionDiagram } from './types';

const diagram: SectionDiagram = {
  id: 'cycle',
  kind: 'flowchart',
  title: 'Cycle',
  nodes: [
    { id: 'a', label: 'A', description: '' },
    { id: 'b', label: 'B', description: '' },
  ],
  edges: [{ id: 'e1', from: 'a', to: 'b', label: '' }],
  series: [],
  citedExcerpts: [],
};

const image = { documentId: '00000000-0000-4000-8000-000000000001', unit: 1, kind: 'png', caption: 'fig' } as PartVisual;
const page = { documentId: '00000000-0000-4000-8000-000000000002', unit: 2, kind: 'pdf', caption: 'p' } as PartVisual;

describe('pickAutoView', () => {
  it('prefers a shared diagram over a reference page', () => {
    expect(pickAutoView(diagram, [page])).toBe('diagram');
  });
  it('uses image or document when there is no diagram', () => {
    expect(pickAutoView(undefined, [image])).toBe('image');
    expect(pickAutoView(undefined, [page])).toBe('page');
    expect(pickAutoView(undefined, [])).toBe('chat');
  });
});

describe('cueAt', () => {
  const cues = [
    { at: 0, nodes: ['a'], edges: [] },
    { at: 40, nodes: ['b'], edges: ['e1'] },
  ];
  const fallback = { nodes: ['a', 'b'], edges: [] };
  it('picks the latest cue at or before the spoken offset', () => {
    expect(cueAt(cues, 0, fallback).nodes).toEqual(['a']);
    expect(cueAt(cues, 39, fallback).nodes).toEqual(['a']);
    expect(cueAt(cues, 40, fallback)).toEqual({ nodes: ['b'], edges: ['e1'] });
  });
  it('falls back when there are no cues', () => {
    expect(cueAt([], 10, fallback)).toEqual(fallback);
  });
});
