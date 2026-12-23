import { missingFlowDescriptions, parseFlowText } from './flow-text';

export type CreateStep = 'name' | 'refs' | 'mode' | 'description' | 'flow' | 'story' | 'asks' | 'done';
export type SourceMode = 'general' | 'references_only' | 'references_and_general';
export type CreateDraft = { title: string; description: string; sourceMode: SourceMode; hasRefs: boolean; flow: string; story: string; askLimit: number };
export type CreateFail = 'name' | 'description' | 'flow' | 'flowDesc' | 'asks';

export const ASK_LIMIT_DEFAULT = 20;
export const ASK_LIMIT_MAX = 100;
const ARABIC_INDIC = '٠١٢٣٤٥٦٧٨٩';
const EASTERN_ARABIC = '۰۱۲۳۴۵۶۷۸۹';

/** Empty uses 20. Accepts Western and Arabic digits. Invalid outside 0–100. */
export function parseAskLimit(raw: string): number | null {
  const western = [...raw.trim()]
    .map((ch) => {
      const i = ARABIC_INDIC.indexOf(ch);
      if (i >= 0) return String(i);
      const j = EASTERN_ARABIC.indexOf(ch);
      if (j >= 0) return String(j);
      return ch;
    })
    .join('');
  if (!western.trim()) return ASK_LIMIT_DEFAULT;
  const token = western.match(/-?\d+/)?.[0];
  if (!token || token.startsWith('-')) return null;
  const n = Number(token);
  if (!Number.isInteger(n) || n < 0 || n > ASK_LIMIT_MAX) return null;
  return n;
}

export function applyCreateAnswer(
  step: CreateStep,
  raw: string,
  draft: CreateDraft,
): { ok: true; step: CreateStep; draft: CreateDraft } | { ok: false; reason: CreateFail } {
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
  if (step === 'description') {
    if (!draft.hasRefs && text.length < 10) return { ok: false, reason: 'description' };
    return { ok: true, step: 'flow', draft: { ...draft, description: text } };
  }
  if (step === 'flow') {
    if (!text) return { ok: true, step: 'story', draft: { ...draft, flow: '' } };
    const parsed = parseFlowText(text);
    if (!parsed) return { ok: false, reason: 'flow' };
    if (missingFlowDescriptions(parsed).length) return { ok: false, reason: 'flowDesc' };
    return { ok: true, step: 'story', draft: { ...draft, flow: text } };
  }
  if (step === 'story') {
    return { ok: true, step: 'asks', draft: { ...draft, story: text } };
  }
  const askLimit = parseAskLimit(raw);
  if (askLimit === null) return { ok: false, reason: 'asks' };
  return { ok: true, step: 'done', draft: { ...draft, askLimit } };
}
