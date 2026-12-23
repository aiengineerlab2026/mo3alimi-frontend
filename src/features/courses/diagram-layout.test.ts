import { describe, expect, it } from 'vitest';
import { layoutDiagram, type Box } from './diagram-layout';
import { diagramSchema } from './types';

const chain = (n: number, kind = 'flowchart', group?: (i: number) => string) =>
  diagramSchema.parse({
    id: 'd', kind, title: 'T',
    nodes: Array.from({ length: n }, (_, i) => ({ id: `n${i}`, label: `Step number ${i} with a longer label`, description: i % 2 ? 'Some description text that wraps' : '', group: group?.(i) ?? '' })),
    edges: Array.from({ length: n - 1 }, (_, i) => ({ id: `e${i}`, from: `n${i}`, to: `n${i + 1}`, label: 'then' })),
  });
const overlap = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

describe('layoutDiagram', () => {
  it('never overlaps cards, also with groups and a branch', () => {
    const d = chain(7, 'architecture', (i) => (i < 3 ? 'Offline' : 'Online'));
    d.edges.push({ id: 'x', from: 'n0', to: 'n5', label: '' });
    const boxes = [...layoutDiagram(d).nodes.values()];
    expect(boxes).toHaveLength(7);
    for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) expect(overlap(a, b)).toBe(false);
  });

  it('runs a chain across a wide panel and down a tall one', () => {
    expect(layoutDiagram(chain(4), 2.2).direction).toBe('LR');
    expect(layoutDiagram(chain(4), 0.5).direction).toBe('TB');
  });

  it('always lays timelines out left to right', () => {
    expect(layoutDiagram(chain(5, 'timeline'), 0.4).direction).toBe('LR');
  });
});
