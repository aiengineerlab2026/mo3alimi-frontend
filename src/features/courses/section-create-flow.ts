export type CreateStep = 'name' | 'refs' | 'mode' | 'description' | 'done';
export type SourceMode = 'general' | 'references_only' | 'references_and_general';
export type CreateDraft = { title: string; description: string; sourceMode: SourceMode; hasRefs: boolean };

export function applyCreateAnswer(
  step: CreateStep,
  raw: string,
  draft: CreateDraft,
): { ok: true; step: CreateStep; draft: CreateDraft } | { ok: false; reason: 'name' | 'description' } {
  const text = raw.trim();
  if (step === 'name') {
    // Empty = let the AI name the section from its content.
    if (text.length === 1) return { ok: false, reason: 'name' };
    return { ok: true, step: 'refs', draft: { ...draft, title: text } };
  }
  if (step === 'refs') {
    return { ok: true, step: draft.hasRefs ? 'mode' : 'description', draft };
  }
  if (step === 'mode') {
    const sourceMode: SourceMode = /only|restrict|فقط|حصرا/.test(text.toLowerCase()) ? 'references_only' : 'references_and_general';
    return { ok: true, step: 'description', draft: { ...draft, sourceMode } };
  }
  if (!draft.hasRefs && text.length < 10) return { ok: false, reason: 'description' };
  return { ok: true, step: 'done', draft: { ...draft, description: text } };
}
