import { describe, expect, it } from 'vitest';
import { previewStartIndex } from './preview-parts';

describe('previewStartIndex', () => {
  it('snaps a part index into the list', () => {
    expect(previewStartIndex(4, 2)).toBe(2);
    expect(previewStartIndex(4, 0)).toBe(0);
    expect(previewStartIndex(4, 9)).toBe(3);
    expect(previewStartIndex(4, -2)).toBe(0);
    expect(previewStartIndex(0, 1)).toBe(0);
    expect(previewStartIndex(3)).toBe(0);
    expect(previewStartIndex(3, Number.NaN)).toBe(0);
  });
});
