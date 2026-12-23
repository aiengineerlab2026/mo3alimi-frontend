import { describe, expect, it } from 'vitest';
import { missingFlowDescriptions, parseFlowText } from './flow-text';

describe('parseFlowText', () => {
  it('parses labels, descriptions and arrows', () => {
    const d = parseFlowText(`Ask: the question\nIndex: chunks\nAsk -> Index: retrieve`);
    expect(d?.nodes.map((n) => n.label)).toEqual(['Ask', 'Index']);
    expect(d && missingFlowDescriptions(d)).toEqual([]);
    expect(d?.edges).toHaveLength(1);
  });
  it('rejects a single node', () => {
    expect(parseFlowText('Only: one')).toBeNull();
  });
});
