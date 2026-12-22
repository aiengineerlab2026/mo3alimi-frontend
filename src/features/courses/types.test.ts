import { describe, expect, it } from 'vitest';
import { refFileProblem, sectionSchema } from './types';

const file = (name: string, size: number) => ({ name, size }) as File;

describe('reference files', () => {
  it('accepts documents up to 20 MB and PNG/JPEG/WebP images up to 10 MB', () => {
    expect(refFileProblem(file('a.pdf', 19 * 1024 * 1024))).toBeNull();
    expect(refFileProblem(file('diagram.PNG', 2 * 1024 * 1024))).toBeNull();
    expect(refFileProblem(file('photo.jpg', 11 * 1024 * 1024))).toBe('tooLarge');
    expect(refFileProblem(file('a.svg', 10))).toBe('badType');
    expect(refFileProblem(file('a.gif', 10))).toBe('badType');
  });

  it('reads references saved before the display flag existed as not shown', () => {
    const refs = sectionSchema.shape.references.parse([{ documentId: '00000000-0000-4000-8000-000000000000', fromUnit: 1, toUnit: 2 }]);
    expect(refs[0]?.showDuringExplanation).toBe(false);
  });
});

describe('part visuals', () => {
  it('reads parts and drafts saved before visuals existed as having none', async () => {
    const { partSchema, draftSchema } = await import('./types');
    expect(partSchema.shape.visuals.parse(undefined)).toEqual([]);
    expect(draftSchema.shape.unusedVisuals.parse(undefined)).toEqual([]);
  });

});
