/** Estimated progress of background generation; plain functions, usable from server and client. */

/** A background generation step: its percent range, and when it started (ms; null = not started). */
export type Stage = { from: number; span: number; since: number | null };

// Lesson phases in order; the slice of 100% each one covers.
const PHASES: Record<string, [number, number]> = { indexing: [0, 10], planning: [10, 30], generating: [40, 35], reviewing: [75, 24] };

/** The lesson's stage from its job phase; unknown phases count as writing the parts. */
export const lessonStage = (phase: string | null | undefined, phaseAt: string | null | undefined): Stage => {
  const [from, span] = PHASES[phase ?? ''] ?? PHASES.generating!;
  return { from, span, since: phaseAt ? Date.parse(phaseAt) : null };
};
/**
 * An exam is one AI call from when it was queued. One made with a new lesson starts once the lesson's storyline is
 * planned (it is written from it, beside the parts), so its bar covers both: half the parts' progress while waiting
 * (up to 20% at the end of planning), then 20 to 99.
 */
export const examStage = (since: number | null, withLesson = false): Stage => (withLesson ? { from: 20, span: 79, since } : { from: 0, span: 99, since });
export const waitingExamStage = (parts: Stage): Stage => ({ from: parts.from / 2, span: parts.span / 2, since: parts.since });
/** ponytail: "made with the lesson" = written while the lesson generates or its draft awaits review; a hand-started one then also starts at 20. */
export const madeWithLesson = (lessonStatus: string | undefined) => lessonStatus === 'generating' || lessonStatus === 'review';

/**
 * ponytail: an estimate, not real progress. AI calls report nothing until done, so each stage eases toward its end
 * (about 63% of its slice after `tau`); it never reaches 100 before the work does. Real progress needs streamed output.
 */
export function percentAt(s: Stage, now: number, tau = 60_000) {
  if (s.since == null) return s.from;
  return Math.min(99, Math.floor(s.from + s.span * (1 - Math.exp(-Math.max(0, now - s.since) / tau))));
}

/** What the lesson tabs show about background work; the page re-renders only when this changes. */
export const progressSig = (lesson: { status: string; phase?: string | null; autoAssessment: boolean }, assessments: readonly { lessonId: string; status: string }[], lessonId: string) =>
  JSON.stringify([lesson.status, lesson.phase ?? null, lesson.autoAssessment, assessments.filter((a) => a.lessonId === lessonId).map((a) => a.status)]);
