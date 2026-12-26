import { EMPTY_AUDIENCE, type Audience } from './types';

/** Course creation as a conversation: one question per step; levels and language are confirmed, not typed. */
export type CourseStep = 'title' | 'description' | 'grade' | 'audience' | 'levels' | 'language' | 'prerequisites' | 'priorKnowledge' | 'logo' | 'banner' | 'voice' | 'done';
export type CourseDraft = { title: string; description: string; grade: string; language: 'ar' | 'en' | null; audience: Audience };
export const EMPTY_COURSE: CourseDraft = { title: '', description: '', grade: '', language: null, audience: EMPTY_AUDIENCE };

/** "Arabic", "عربي", "ar"… → the language code, or null when the answer names neither. */
export function parseLanguage(raw: string): 'ar' | 'en' | null {
  const s = raw.trim().toLowerCase();
  if (/^(ar|arabic)\b|عرب/.test(s)) return 'ar';
  if (/^(en|english)\b|انجليز|إنجليز|انكليز/.test(s)) return 'en';
  return null;
}

export type CourseAnswer = { ok: true; step: CourseStep; draft: CourseDraft } | { ok: false; reason: 'title' | 'audience' | 'language' };

/** `offerVoice`: ask, last, whether to record the teacher's voice (cloning is set up and they have none yet). */
export function applyCourseAnswer(step: CourseStep, raw: string, draft: CourseDraft, offerVoice = false): CourseAnswer {
  const text = raw.trim();
  switch (step) {
    case 'title':
      return text.length < 2 ? { ok: false, reason: 'title' } : { ok: true, step: 'description', draft: { ...draft, title: text.slice(0, 160) } };
    case 'description':
      return { ok: true, step: 'grade', draft: { ...draft, description: text.slice(0, 2000) } };
    case 'grade':
      return { ok: true, step: 'audience', draft: { ...draft, grade: text.slice(0, 40) } };
    case 'audience':
      return text.length < 3 ? { ok: false, reason: 'audience' } : { ok: true, step: 'levels', draft: { ...draft, audience: { ...draft.audience, targetAudience: text.slice(0, 500) } } };
    case 'levels':
      // The levels are edited inline under the question; sending just confirms them.
      return { ok: true, step: 'language', draft };
    case 'language': {
      // Empty confirms the suggested language; otherwise the answer must name one.
      const language = text ? parseLanguage(text) : draft.language;
      return language ? { ok: true, step: 'prerequisites', draft: { ...draft, language } } : { ok: false, reason: 'language' };
    }
    case 'prerequisites':
      return { ok: true, step: 'priorKnowledge', draft: { ...draft, audience: { ...draft.audience, prerequisites: text.slice(0, 2000) } } };
    case 'priorKnowledge':
      return { ok: true, step: 'logo', draft: { ...draft, audience: { ...draft.audience, priorKnowledge: text.slice(0, 2000) } } };
    case 'logo':
      // The image (if any) is picked in the chat; without one, AI draws a default after creation. Same for the banner.
      return { ok: true, step: 'banner', draft };
    case 'banner':
      return { ok: true, step: offerVoice ? 'voice' : 'done', draft };
    case 'voice':
      // Recording happens in a dialog; any typed answer (or none) goes on without it.
      return { ok: true, step: 'done', draft };
    default:
      return { ok: true, step, draft };
  }
}
