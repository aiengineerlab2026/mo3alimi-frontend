import type { Part, SectionDraft } from './types';

/** First part to play in preview; out-of-range values snap to a real index. */
export function previewStartIndex(total: number, from?: number): number {
  if (total <= 0) return 0;
  if (from == null || !Number.isFinite(from)) return 0;
  return Math.min(total - 1, Math.max(0, Math.trunc(from)));
}

/** Draft parts in the saved-part shape, so the lesson preview can play them before anything is saved. */
export function partsFromDraft(sectionId: string, draft: SectionDraft): Part[] {
  return draft.parts.map((p, i) => ({
    ...p,
    id: `draft-${i}`,
    partKey: p.key ?? '',
    sectionId,
    position: i,
    maxAttempts: 3,
    allowSkip: true,
    aiGenerated: true,
    approved: false,
    updatedAt: new Date(0),
  }));
}
