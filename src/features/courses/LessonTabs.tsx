import type { Dictionary } from '@/i18n/get-dictionary';
import { madeWithLesson, examStage, lessonStage, waitingExamStage, type Stage } from './generation-progress';
import { LessonTabsNav } from './LessonTabsNav';

export type Busy = { parts: Stage | null; exam: Stage | null };

/** What each tab is still writing in the background: the lesson's parts, and its exam (queued after the draft, or being written). */
export function tabsBusy(lesson: { status: string; autoAssessment: boolean; phase?: string | null; phaseAt?: string | null }, assessments: readonly { lessonId: string; status: string; updatedAt: Date | string }[], lessonId: string): Busy {
  const parts = lesson.status === 'generating';
  const writing = assessments.find((a) => a.lessonId === lessonId && a.status === 'generating');
  const partsStage = parts ? lessonStage(lesson.phase, lesson.phaseAt) : null;
  return {
    parts: partsStage,
    exam: writing ? examStage(new Date(writing.updatedAt).getTime(), madeWithLesson(lesson.status)) : lesson.autoAssessment && partsStage ? waitingExamStage(partsStage) : null,
  };
}

/**
 * Back to the course, then Parts | Exam. `examHref` set: both panels are on this page (LessonWorkspace) and the tabs
 * switch them in memory; without it each tab is its own route (the assessment page).
 */
export function LessonTabs({ t, base, active, counts, busy, examHref, sig }: { t: Dictionary['courses']; base: string; active: 'parts' | 'exam'; /** Parts in the lesson, questions in its exams. */ counts?: { parts: number; questions: number }; /** Background work per tab: a spinner and an estimated percent; the page refreshes until done. */ busy?: Busy; examHref?: string; /** progressSig of what was rendered: re-render only when it changes. */ sig?: string }) {
  const labels = { label: t.lessonTabs.label, parts: t.lessonTabs.parts, exam: t.lessonTabs.exam, allLessons: t.allLessons, generating: t.generating, questions: counts?.questions ? t.lessonTabs.questionsN.replace('{n}', String(counts.questions)) : null };
  return <LessonTabsNav labels={labels} base={base} active={active} partsCount={counts ? counts.parts : null} busy={busy ?? null} examHref={examHref ?? null} sig={sig ?? null} />;
}
