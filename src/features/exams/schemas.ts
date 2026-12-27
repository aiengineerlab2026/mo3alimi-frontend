import { z } from 'zod';

const date = z.coerce.date();
const lang = z.enum(['ar', 'en']);
const option = z.object({ id: z.string(), text: z.string() });
const status = z.enum(['draft', 'published']);
const attemptStatus = z.enum(['in_progress', 'grading', 'graded']);
export const QUESTION_TYPES = ['multiple_choice', 'free_text', 'matching'] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];
const qType = z.enum(QUESTION_TYPES);
const answer = z.union([z.string(), z.array(z.number())]).nullable();

/* teacher */
export const teacherQuestionSchema = z.object({
  id: z.uuid(),
  position: z.number(),
  type: qType,
  prompt: z.string(),
  marks: z.number(),
  options: z.array(option).nullable(),
  correctOptionId: z.string().nullable(),
  pairs: z.array(z.object({ left: z.string(), right: z.string() })).nullable(),
  expectedAnswer: z.string().nullable(),
  rubric: z.string().nullable(),
  lessonId: z.uuid().nullable(),
  topic: z.string(),
  source: z.enum(['manual', 'ai']),
});
export type TeacherQuestion = z.output<typeof teacherQuestionSchema>;

export const examSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  description: z.string().catch(''),
  language: lang,
  totalMarks: z.number(),
  marksUsed: z.number(),
  status,
  course: z.object({ id: z.uuid(), title: z.string() }).nullable(),
  lesson: z.object({ id: z.uuid(), title: z.string() }).nullable(),
  dueAt: date.nullable(),
  timeLimitMinutes: z.number().nullable(),
  maxAttempts: z.number(),
  recipients: z.array(z.object({ id: z.uuid(), displayName: z.string() })),
  generating: z.boolean(),
  lastError: z.string().nullable(),
  template: z.boolean(),
  attempts: z.number(),
  questions: z.array(teacherQuestionSchema),
  publishedAt: date.nullable(),
  createdAt: date,
});
export type Exam = z.output<typeof examSchema>;

export const examListSchema = z.object({
  items: z.array(
    z.object({
      id: z.uuid(),
      title: z.string(),
      status,
      courseTitle: z.string().nullable(),
      lessonId: z.uuid().nullable().catch(null),
      totalMarks: z.number(),
      questions: z.number(),
      dueAt: date.nullable(),
      students: z.number(),
      graded: z.number(),
      needsReview: z.number(),
      avgPercent: z.number().nullable(),
      createdAt: date,
    }),
  ),
});

export const examOptionsSchema = z.object({
  courses: z.array(z.object({ id: z.uuid(), title: z.string(), language: lang, lessons: z.array(z.object({ id: z.uuid(), title: z.string() })), learners: z.array(z.object({ id: z.uuid(), displayName: z.string() })) })),
});
export type ExamOptions = z.output<typeof examOptionsSchema>;

export const templatesSchema = z.object({ items: z.array(z.object({ id: z.uuid(), title: z.string(), language: lang, totalMarks: z.number(), questions: z.number(), owner: z.string(), publishedAt: date.nullable() })) });

const weakness = z.object({ key: z.string(), label: z.string(), accuracy: z.number(), answers: z.number() });
export const resultsSchema = z.object({
  students: z.array(
    z.object({
      studentId: z.uuid(),
      displayName: z.string(),
      attempts: z.array(z.object({ id: z.uuid(), number: z.number(), status: attemptStatus, score: z.number().nullable(), needsReview: z.boolean(), submittedAt: date.nullable() })),
      best: z.number().nullable(),
      firstAttempt: z.number().nullable(),
      weakest: z.array(weakness),
    }),
  ),
  questions: z.array(z.object({ id: z.uuid(), position: z.number(), prompt: z.string(), marks: z.number(), answered: z.number(), firstAttemptAccuracy: z.number().nullable(), avgMarks: z.number().nullable() })),
  weakLessons: z.array(weakness),
  weakTopics: z.array(weakness),
});

export const reviewSchema = z.object({
  attempt: z.object({ id: z.uuid(), number: z.number(), status: attemptStatus, score: z.number().nullable(), maxScore: z.number(), needsReview: z.boolean(), student: z.object({ id: z.uuid(), displayName: z.string() }), submittedAt: date.nullable() }),
  answers: z.array(
    z.object({
      question: teacherQuestionSchema.extend({ rights: z.array(z.string()).nullable() }),
      answer,
      marks: z.number().nullable(),
      aiMarks: z.number().nullable(),
      gradedBy: z.enum(['auto', 'ai', 'teacher']).nullable(),
      feedback: z.string(),
    }),
  ),
});
export type Review = z.output<typeof reviewSchema>;

/* learner */
const examHead = z.object({ id: z.uuid(), title: z.string(), language: lang, totalMarks: z.number(), maxAttempts: z.number(), timeLimitMinutes: z.number().nullable() });
const learnerQuestion = z.object({ id: z.uuid(), position: z.number(), type: qType, prompt: z.string(), marks: z.number(), options: z.array(option).nullable(), lefts: z.array(z.string()).nullable(), rights: z.array(z.string()).nullable() });
export type LearnerQuestion = z.output<typeof learnerQuestion>;
export const attemptSchema = z.object({
  id: z.uuid(),
  exam: examHead,
  number: z.number(),
  status: attemptStatus,
  startedAt: date,
  endsAt: date.nullable(),
  submittedAt: date.nullable(),
  score: z.number().nullable(),
  provisional: z.boolean(),
  questions: z.array(
    learnerQuestion.extend({
      answer,
      awarded: z.number().nullable(),
      feedback: z.string(),
      correctOptionId: z.string().nullable(),
      correctRights: z.array(z.number()).nullable(),
      expectedAnswer: z.string().nullable(),
    }),
  ),
});
export type Attempt = z.output<typeof attemptSchema>;
export const previewSchema = z.object({ exam: examHead, questions: z.array(learnerQuestion) });

export const myExamsSchema = z.object({
  items: z.array(
    z.object({
      id: z.uuid(),
      title: z.string(),
      courseTitle: z.string().nullable(),
      lessonId: z.uuid().nullable().catch(null),
      totalMarks: z.number(),
      questions: z.number(),
      dueAt: date.nullable(),
      timeLimitMinutes: z.number().nullable(),
      maxAttempts: z.number(),
      attemptsUsed: z.number(),
      open: z.boolean(),
      inProgressId: z.uuid().nullable(),
      latestId: z.uuid().nullable(),
      best: z.number().nullable(),
      provisional: z.boolean(),
    }),
  ),
});

/** Marks shown with at most one decimal (matching gives halves). */
export const marks = (n: number | null | undefined) => (n === null || n === undefined ? '–' : String(Math.round(n * 10) / 10));

export const MAX_GENERATE = 20;
/** "add 20 questions" / "أضف ٢٠ سؤالا" → 20 (capped); null when the request names no count. */
export function askedCount(text: string): number | null {
  const m = text.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).match(/(\d+)\s*(?:\S+\s+)?(?:questions?|qs?\b|سؤال|أسئلة|اسئلة|اسئله|أسئله)/i);
  return m ? Math.min(MAX_GENERATE, Math.max(1, Number(m[1]))) : null;
}

/** The AI may write up to this many and keep a random `count` of them. */
export const MAX_POOL = 30;
/** A course's reference documents the AI can ground questions in (only what the picker needs). */
export const examDocumentsSchema = z.object({ items: z.array(z.object({ id: z.uuid(), fileName: z.string(), status: z.string() })) });
