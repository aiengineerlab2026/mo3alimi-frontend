import { QUESTION_TYPES, type Part } from './types';

const PLACEHOLDER = /\{\{(p\d+|last|answer|[a-z][\w-]{0,31})\}\}/gi;

/** Learner text is untrusted: strip braces so it cannot inject later placeholders. */
export function sanitizeSlotValue(raw: string): string {
  return raw.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim().slice(0, 400);
}

export function fillSlots(template: string, slots: Record<string, string>): string {
  return template.replace(PLACEHOLDER, (_, key: string) => slots[key.toLowerCase()] ?? '');
}

export function keysForPart(index: number, title: string): string[] {
  const keys = [`p${index + 1}`];
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  if (slug && /^[a-z][\w-]{0,31}$/i.test(slug)) keys.push(slug);
  return keys;
}

export function rememberAnswer(slots: Record<string, string>, index: number, title: string, value: string): Record<string, string> {
  const v = sanitizeSlotValue(value);
  const next: Record<string, string> = { ...slots, last: v, answer: v };
  for (const k of keysForPart(index, title)) next[k.toLowerCase()] = v;
  return next;
}

/** Interactive questions always pause for input; other question types need a prompt. */
export function collectsInput(part: Part): boolean {
  return part.type === 'interactive_question' || (QUESTION_TYPES.has(part.type) && !!part.question);
}

/** Collect-only: use the answer in later parts; do not treat it as a scored quiz. */
export function isCollectPart(part: Part): boolean {
  return part.type === 'interactive_question' && !part.correctOptionId;
}

const FILE_ASK = /attach|upload|\bfiles?\b|pdf|docx|pptx|screenshot|ملف|مرفق|صورة|مستند/i;

/** True when the prompt asks the learner to provide a file, not only typed text. */
export function questionNeedsFiles(part: Part): boolean {
  if (part.type === 'multiple_choice' || !collectsInput(part)) return false;
  return FILE_ASK.test(`${part.question ?? ''}\n${part.content}`);
}
