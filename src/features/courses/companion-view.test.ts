import { describe, expect, it } from 'vitest';
import { cueAt, getCompanion, pickAutoView, playCompanion } from './companion-view';
import { diagramSchema, type PartVisual } from './types';

const diagram = diagramSchema.parse({
  id: 'cycle',
  kind: 'flowchart',
  title: 'Cycle',
  nodes: [
    { id: 'a', label: 'A', description: '' },
    { id: 'b', label: 'B', description: '' },
  ],
  edges: [{ id: 'e1', from: 'a', to: 'b', label: '' }],
});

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


describe('playCompanion zoom target', () => {
  const none = { nodes: [], edges: [] };
  it("zooms on the part's cards while nothing is lit, and keeps them for a follow-up line on the same diagram", () => {
    playCompanion({ diagrams: [diagram], focus: { diagramId: 'cycle', nodes: ['b'], edges: [], cues: [] }, visuals: [], highlight: none });
    expect(getCompanion()?.focusNodes).toEqual(['b']);
    playCompanion({ diagrams: [diagram], focus: null, visuals: [], highlight: none });
    expect(getCompanion()?.focusNodes).toEqual(['b']);
  });
});

describe('animation restarts', () => {
  it('counts a play only when a different visual comes on screen, not for later lines about the same part', () => {
    const gif = { documentId: '00000000-0000-4000-8000-000000000003', unit: 1, kind: 'gif', caption: 'jumps' } as PartVisual;
    const show = (v: PartVisual) => playCompanion({ diagrams: [], focus: null, visuals: [v], highlight: { nodes: [], edges: [] } });
    show(gif);
    const first = getCompanion()?.plays ?? 0;
    show(gif); // e.g. "Is that clear?" on the same part
    expect(getCompanion()?.plays).toBe(first);
    show(image);
    show(gif); // the next part shows the animation again: it starts over
    expect(getCompanion()?.plays).toBe(first + 2);
  });
});
