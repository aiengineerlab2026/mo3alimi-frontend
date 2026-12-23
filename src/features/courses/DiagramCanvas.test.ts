import { describe, expect, it } from 'vitest';
import { readingOrder } from './DiagramCanvas';

describe('readingOrder', () => {
  it('follows the arrows, keeps branches together and still lists cycles and loose nodes', () => {
    const nodes = ['answer', 'docs', 'query', 'chunk', 'loose', 'a', 'b'].map((id) => ({ id }));
    const edges = [
      { from: 'docs', to: 'chunk' },
      { from: 'chunk', to: 'query' },
      { from: 'query', to: 'answer' },
      { from: 'a', to: 'b' },
      { from: 'b', to: 'a' },
    ];
    expect(readingOrder(nodes, edges)).toEqual(['docs', 'chunk', 'query', 'answer', 'loose', 'a', 'b']);
  });

  it('places a join after all of its inputs (two pipelines meeting)', () => {
    const nodes = ['db', 'docs', 'chunk', 'q', 'vec', 'topk', 'llm'].map((id) => ({ id }));
    const edges = [
      { from: 'docs', to: 'chunk' },
      { from: 'chunk', to: 'db' },
      { from: 'q', to: 'vec' },
      { from: 'vec', to: 'topk' },
      { from: 'db', to: 'topk' },
      { from: 'topk', to: 'llm' },
    ];
    expect(readingOrder(nodes, edges)).toEqual(['docs', 'chunk', 'db', 'q', 'vec', 'topk', 'llm']);
  });
});
