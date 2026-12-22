import { z } from 'zod';

export const PART_TYPES = [
  'introduction',
  'concept',
  'worked_example',
  'illustration',
  'resource',
  'interactive_question',
  'multiple_choice',
  'open_question',
  'exercise',
  'checkpoint',
  'summary',
] as const;
export type PartType = (typeof PART_TYPES)[number];
export const QUESTION_TYPES: ReadonlySet<PartType> = new Set(['interactive_question', 'multiple_choice', 'open_question', 'exercise', 'checkpoint']);

const date = z.coerce.date();

export const courseSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  language: z.enum(['ar', 'en']),
  description: z.string(),
  status: z.string(),
  sectionCount: z.number(),
  createdAt: date,
  updatedAt: date,
});

export const sectionSchema = z.object({
  id: z.uuid(),
  courseId: z.uuid(),
  position: z.number(),
  title: z.string(),
  targetAudience: z.string(),
  description: z.string(),
  sourceMode: z.string(),
  status: z.enum(['draft', 'generating', 'review', 'ready', 'failed']),
  summary: z.string(),
  objectives: z.array(z.string()),
  durationMinutes: z.number().nullable(),
  suggestedAssessments: z.array(z.string()),
  lastError: z.string().nullable(),
  needsReview: z.boolean(),
  autoAssessment: z.boolean(),
  contextWarning: z.string().nullable(),
  phase: z.string().nullable().optional(),
  references: z.array(z.object({ documentId: z.uuid(), fromUnit: z.number(), toUnit: z.number() })),
  partCount: z.number(),
  updatedAt: date,
});

/** Teacher view of a part. Includes private grading fields: never pass this shape to a student page. */
export const partSchema = z.object({
  id: z.uuid(),
  sectionId: z.uuid(),
  position: z.number(),
  type: z.enum(PART_TYPES),
  title: z.string(),
  content: z.string(),
  narration: z.string(),
  question: z.string().nullable(),
  options: z.array(z.object({ id: z.string(), text: z.string() })).nullable(),
  interactionRequired: z.boolean(),
  hint: z.string().nullable(),
  correctFeedback: z.string().nullable(),
  incorrectFeedback: z.string().nullable(),
  objectives: z.array(z.string()),
  citations: z.array(z.string()),
  maxAttempts: z.number(),
  allowSkip: z.boolean(),
  attachmentRequired: z.boolean().default(false),
  expectedAnswer: z.string().nullable(),
  correctOptionId: z.string().nullable(),
  rubric: z.string().nullable(),
  aiGenerated: z.boolean(),
  approved: z.boolean(),
  updatedAt: date,
});

export const DOC_KINDS = ['pdf', 'docx', 'pptx', 'txt'] as const;
export const documentSchema = z.object({
  id: z.uuid(),
  fileName: z.string(),
  kind: z.enum(DOC_KINDS),
  sizeBytes: z.number(),
  status: z.enum(['processing', 'ready', 'failed']),
  errorCode: z.string().nullable(),
  unitCount: z.number(),
  unitLabels: z.array(z.string()).nullable(),
  flagged: z.boolean(),
});
export const documentListSchema = z.object({ items: z.array(documentSchema) });
export const jobSchema = z.object({ id: z.uuid(), status: z.enum(['queued', 'running', 'succeeded', 'failed', 'cancelled']), errorCode: z.string().nullable(), phase: z.string().nullable() });

export const courseDetailSchema = z.object({ course: courseSchema, sections: z.array(sectionSchema) });
/** AI-generated plan awaiting the teacher's review; nothing is saved to the section until it is accepted. */
export const draftSchema = z.object({
  title: z.string(),
  summary: z.string(),
  objectives: z.array(z.string()),
  durationMinutes: z.number(),
  suggestedAssessments: z.array(z.string()).default([]),
  parts: z.array(
    partSchema.pick({ type: true, title: true, content: true, narration: true, question: true, options: true, correctOptionId: true, expectedAnswer: true, rubric: true, interactionRequired: true, attachmentRequired: true, hint: true, correctFeedback: true, incorrectFeedback: true, objectives: true, citations: true }),
  ),
  contextWarning: z.string().nullable(),
});
export type SectionDraft = z.infer<typeof draftSchema>;
export const sectionDetailSchema = z.object({ section: sectionSchema, parts: z.array(partSchema), draft: draftSchema.nullable() });

export type Course = z.output<typeof courseSchema>;
export type Section = z.output<typeof sectionSchema>;
export type Part = z.output<typeof partSchema>;
export type CourseDocument = z.output<typeof documentSchema>;
export type SectionRef = Section['references'][number];
export type SourceMode = 'general' | 'references_only' | 'references_and_general';

export const ASSESSMENT_Q_TYPES = ['multiple_choice', 'true_false', 'short_answer', 'essay'] as const;
export type AssessmentQType = (typeof ASSESSMENT_Q_TYPES)[number];
export const assessmentSchema = z.object({
  id: z.uuid(),
  courseId: z.uuid(),
  sectionId: z.uuid(),
  title: z.string(),
  instructions: z.string(),
  source: z.enum(['manual', 'ai']),
  status: z.enum(['generating', 'draft', 'published', 'failed']),
  lastError: z.string().nullable(),
  questionCount: z.number(),
  updatedAt: date,
});
export const assessmentListSchema = z.object({ items: z.array(assessmentSchema) });
/** Teacher view: includes the answer key. Never pass to a student page. */
export const assessmentQuestionSchema = z.object({
  id: z.uuid(),
  assessmentId: z.uuid(),
  position: z.number(),
  type: z.enum(ASSESSMENT_Q_TYPES),
  prompt: z.string(),
  options: z.array(z.object({ id: z.string(), text: z.string() })).nullable(),
  points: z.number(),
  correctOptionId: z.string().nullable(),
  expectedAnswer: z.string().nullable(),
  rubric: z.string().nullable(),
});
export const assessmentDetailSchema = z.object({ assessment: assessmentSchema, questions: z.array(assessmentQuestionSchema) });
export type Assessment = z.output<typeof assessmentSchema>;
export type AssessmentQuestion = z.output<typeof assessmentQuestionSchema>;
