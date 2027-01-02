import { CERTIFICATE_TEMPLATES } from './certificate';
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

/** Audience and teaching settings: set on the course, inherited by lessons. A null level = the AI chooses. */
export const DIFFICULTY = ['beginner', 'intermediate', 'advanced'] as const;
export const VOCABULARY = ['simple', 'standard', 'technical'] as const;
export const DEPTH = ['overview', 'standard', 'in_depth'] as const;
export const STYLE = ['friendly', 'academic', 'practical', 'socratic'] as const;
export const LEVELS = { difficulty: DIFFICULTY, vocabulary: VOCABULARY, depth: DEPTH, style: STYLE } as const;
export type LevelKey = keyof typeof LEVELS;
export const audienceSchema = z.object({
  targetAudience: z.string().default(''),
  difficulty: z.enum(DIFFICULTY).nullable().default(null),
  vocabulary: z.enum(VOCABULARY).nullable().default(null),
  depth: z.enum(DEPTH).nullable().default(null),
  style: z.enum(STYLE).nullable().default(null),
  prerequisites: z.string().default(''),
  priorKnowledge: z.string().default(''),
});
export type Audience = z.output<typeof audienceSchema>;
export const EMPTY_AUDIENCE: Audience = audienceSchema.parse({});
/** Lesson overrides: an absent key inherits the course. */
export const audienceOverrideSchema = z.object({
  difficulty: z.enum(DIFFICULTY).nullable().optional(),
  vocabulary: z.enum(VOCABULARY).nullable().optional(),
  depth: z.enum(DEPTH).nullable().optional(),
  style: z.enum(STYLE).nullable().optional(),
  prerequisites: z.string().optional(),
  priorKnowledge: z.string().optional(),
});
export type AudienceOverride = z.output<typeof audienceOverrideSchema>;
export const recommendationSchema = z.object({
  difficulty: z.enum(DIFFICULTY),
  vocabulary: z.enum(VOCABULARY),
  depth: z.enum(DEPTH),
  style: z.enum(STYLE),
  language: z.enum(['ar', 'en']).nullable(),
});

/** The teacher's own cloned narration voice (the provider id never reaches the browser). */
export const voiceSchema = z.object({ available: z.boolean(), voice: z.object({ createdAt: z.string() }).nullable() });
export type VoiceStatus = z.infer<typeof voiceSchema>;
/** Narration accents per course language (TTS locales); '' = the language default. */
export const ACCENTS = { ar: ['ar-XA', 'ar-EG'], en: ['en-US', 'en-GB', 'en-IN', 'en-AU'] } as const;
export const PREBUILT_VOICES = ['Kore', 'Puck', 'Charon', 'Aoede', 'Leda', 'Fenrir', 'Orus', 'Zephyr'] as const;

export const courseSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  language: z.enum(['ar', 'en']),
  description: z.string(),
  /** Optional school grade the course is for; '' = not set. */
  grade: z.string().catch(''),
  audience: audienceSchema.default(EMPTY_AUDIENCE),
  narrationVoice: z.string().default('auto'),
  narrationAccent: z.string().default(''),
  status: z.string(),
  visibility: z.enum(['private', 'public']).catch('private'),
  profileVisible: z.boolean().catch(false),
  certificate: z.enum(CERTIFICATE_TEMPLATES).catch('classic'),
  sourceCourseId: z.uuid().nullable().catch(null),
  /** The caller's standing: the creator, or a teacher an organization assigned (editor: may also edit). */
  access: z.enum(['owner', 'editor', 'teacher', 'viewer']).catch('owner'),
  /** Whose recorded voice narrates the course for every listener; null = a server voice. */
  narrator: z.string().nullable().catch(null),
  lessonCount: z.number(),
  /** Course list only (card numbers); absent elsewhere. */
  partCount: z.number().catch(0),
  learnerCount: z.number().catch(0),
  /** Lesson titles in order (course list only). */
  lessons: z.array(z.string()).catch([]),
  /** When the logo last changed (its cache key), or null without one. */
  logoAt: z.string().nullable().catch(null),
  bannerAt: z.string().nullable().catch(null),
  /** Signed direct link to the image in the R2 courses bucket (expires; never stored). */
  logoUrl: z.url({ protocol: /^https$/ }).nullable().catch(null),
  bannerUrl: z.url({ protocol: /^https$/ }).nullable().catch(null),
  createdAt: date,
  updatedAt: date,
});

/** A course's two images: a square logo and a wide banner (the course card's cover). */
export type CourseImageSlot = 'logo' | 'banner';
/**
 * A course image: the signed direct link to the R2 courses bucket when the backend sent one, else the same-origin
 * route (its timestamp makes each new image a new URL). `visitor`: the signed-out home page, listed courses only.
 */
export function courseImageSrc(c: { id: string; logoAt: string | null; bannerAt: string | null; logoUrl?: string | null; bannerUrl?: string | null }, slot: CourseImageSlot, visitor = false) {
  const direct = slot === 'logo' ? c.logoUrl : c.bannerUrl;
  if (direct) return direct;
  const at = slot === 'logo' ? c.logoAt : c.bannerAt;
  return at ? `/api/v1/${visitor ? 'public/' : ''}courses/${c.id}/images/${slot}?v=${encodeURIComponent(at)}` : null;
}
export const COURSE_IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp';
export const COURSE_IMAGE_MAX_BYTES = 4 * 1024 * 1024;
export const isCourseImageFile = (f: File) => COURSE_IMAGE_ACCEPT.split(',').includes(f.type) && f.size <= COURSE_IMAGE_MAX_BYTES;
export const courseImageAtSchema = z.object({ at: z.string(), url: z.url({ protocol: /^https$/ }).nullable().optional() });

export const lessonSchema = z.object({
  id: z.uuid(),
  courseId: z.uuid(),
  position: z.number(),
  title: z.string(),
  targetAudience: z.string(),
  audienceOverride: audienceOverrideSchema.default({}),
  description: z.string(),
  teacherStory: z.string().catch(''),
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
  phaseAt: z.string().nullable().optional(),
  askLimit: z.number().int().catch(20),
  narrationVoice: z.string().nullable().catch(null),
  dueAt: date.nullable().catch(null),
  references: z.array(z.object({ documentId: z.uuid(), fromUnit: z.number(), toUnit: z.number(), showDuringExplanation: z.boolean().default(false) })),
  partCount: z.number(),
  updatedAt: date,
});

/** Teacher view of a part. Includes private grading fields: never pass this shape to a student page. */
export const DOC_KINDS = ['pdf', 'docx', 'pptx', 'txt', 'png', 'jpeg', 'webp', 'gif'] as const;

/** A reference page/image shown in the material panel while a part is narrated. */
export const visualSchema = z.object({ documentId: z.uuid(), unit: z.number(), kind: z.enum(DOC_KINDS), caption: z.string(), fileName: z.string().optional(), url: z.url({ protocol: /^https$/ }).nullable().catch(null).optional() });
/** Where a visual's picture loads from: its signed R2 link (still images), else the units route (PDF pages, GIFs). */
export const visualSrc = (v: { documentId: string; unit: number; url?: string | null }) => v.url ?? `/api/v1/documents/${v.documentId}/units/${v.unit}/image`;
export type PartVisual = z.output<typeof visualSchema>;

export const DIAGRAM_KINDS = ['flowchart', 'architecture', 'timeline', 'mindmap', 'chart', 'comparison', 'decision_tree', 'relationship'] as const;
export type DiagramKind = (typeof DIAGRAM_KINDS)[number];
export const NODE_TYPES = ['input', 'process', 'database', 'decision', 'output', 'model', 'actor', 'concept', 'note'] as const;
export const NODE_ICONS = ['file', 'database', 'cpu', 'brain', 'user', 'search', 'message', 'settings', 'cloud', 'lock', 'book', 'chart', 'check', 'alert', 'clock', 'layers', 'globe', 'code'] as const;
export type NodeType = (typeof NODE_TYPES)[number];
export type NodeIcon = (typeof NODE_ICONS)[number];
// Unknown values from a newer backend degrade to defaults instead of failing the whole page.
export const diagramNodeSchema = z.object({
  id: z.string(),
  label: z.string(),
  description: z.string().default(''),
  type: z.enum(NODE_TYPES).catch('process'),
  icon: z.enum(NODE_ICONS).nullable().catch(null),
  group: z.string().catch(''),
  /** Optional details shown when the node is opened: why it exists, what goes in/out, a concrete example. */
  purpose: z.string().catch(''),
  input: z.string().catch(''),
  output: z.string().catch(''),
  example: z.string().catch(''),
});
export const diagramEdgeSchema = z.object({ id: z.string(), from: z.string(), to: z.string(), label: z.string().default('') });
export const diagramCueSchema = z.object({ at: z.number().int().default(-1), quote: z.string().optional(), nodes: z.array(z.string()).default([]), edges: z.array(z.string()).default([]) });
export const diagramFocusSchema = z.object({
  diagramId: z.string(),
  nodes: z.array(z.string()).default([]),
  edges: z.array(z.string()).default([]),
  cues: z.array(diagramCueSchema).default([]),
});
export const diagramSchema = z.object({
  id: z.string(),
  kind: z.enum(DIAGRAM_KINDS),
  title: z.string(),
  nodes: z.array(diagramNodeSchema).default([]),
  edges: z.array(diagramEdgeSchema).default([]),
  chartType: z.enum(['bar', 'line', 'area', 'pie']).catch('bar'),
  series: z.array(z.object({ name: z.string(), points: z.array(z.object({ label: z.string(), value: z.number() })).default([]) })).default([]),
  citedExcerpts: z.array(z.string()).default([]),
});
export type LessonDiagram = z.output<typeof diagramSchema>;
export type DiagramFocus = z.output<typeof diagramFocusSchema>;
export type DiagramCue = z.output<typeof diagramCueSchema>;
export type MaterialView = 'diagram' | 'image' | 'page' | 'chat';

export const partSchema = z.object({
  id: z.uuid(),
  /** Stable across edits, reorders and regeneration; part videos attach to it. */
  partKey: z.string().catch(''),
  lessonId: z.uuid(),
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
  visuals: z.array(visualSchema).default([]),
  /** 1-based earlier collect-only questions whose answers this part adapts to (runtime AI adaptation). */
  usesAnswers: z.array(z.number().int()).default([]),
  diagramFocus: diagramFocusSchema.nullable().default(null),
  /** What students see when the part has both a diagram and an image/page; null = automatic (diagram first). */
  material: z.enum(['diagram', 'visual']).nullable().default(null),
  expectedAnswer: z.string().nullable(),
  correctOptionId: z.string().nullable(),
  rubric: z.string().nullable(),
  aiGenerated: z.boolean(),
  approved: z.boolean(),
  updatedAt: date,
});

export const isImageKind = (k: string) => k === 'png' || k === 'jpeg' || k === 'webp' || k === 'gif';
/** Same limits as the backend (which re-checks by file bytes). */
export const REF_ACCEPT = '.pdf,.docx,.pptx,.txt,.png,.jpg,.jpeg,.webp,.gif';
const REF_EXT = /\.(pdf|docx|pptx|txt|png|jpe?g|webp|gif)$/i;
export const refFileProblem = (f: File): 'badType' | 'tooLarge' | null =>
  !REF_EXT.test(f.name) ? 'badType' : f.size > (/\.(png|jpe?g|webp|gif)$/i.test(f.name) ? 10 : 20) * 1024 * 1024 ? 'tooLarge' : null;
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
  aiGenerated: z.boolean().catch(false),
  url: z.url({ protocol: /^https$/ }).nullable().catch(null).optional(),
});
export const documentListSchema = z.object({ items: z.array(documentSchema) });
export const jobSchema = z.object({ id: z.uuid(), status: z.enum(['queued', 'running', 'succeeded', 'failed', 'cancelled']), errorCode: z.string().nullable(), phase: z.string().nullable() });

export const courseDetailSchema = z.object({ course: courseSchema, lessons: z.array(lessonSchema) });
/** PATCH /courses/:id: generated lessons whose content no longer matches the new settings. */
export const courseUpdateSchema = courseSchema.extend({ affectedLessons: z.array(z.object({ id: z.uuid(), title: z.string() })).default([]) });
/** AI-generated plan awaiting the teacher's review; nothing is saved to the lesson until it is accepted. */
export const draftSchema = z.object({
  title: z.string(),
  summary: z.string(),
  objectives: z.array(z.string()),
  durationMinutes: z.number(),
  suggestedAssessments: z.array(z.string()).default([]),
  parts: z.array(
    partSchema.pick({ type: true, title: true, content: true, narration: true, question: true, options: true, correctOptionId: true, expectedAnswer: true, rubric: true, interactionRequired: true, attachmentRequired: true, visuals: true, usesAnswers: true, diagramFocus: true, material: true, hint: true, correctFeedback: true, incorrectFeedback: true, objectives: true, citations: true }).extend({
      key: z.string().optional(),
    }),
  ),
  diagrams: z.array(diagramSchema).default([]),
  contextWarning: z.string().nullable(),
  unusedVisuals: z.array(z.string()).default([]),
});
export type LessonDraft = z.infer<typeof draftSchema>;
/** POST /lessons/:id/tutor: an adapted part or feedback on an answer (never carries answer keys). */
export const tutorTurnSchema = z.discriminatedUnion('task', [
  z.object({ task: z.literal('adapt'), content: z.string(), narration: z.string(), cues: z.array(diagramCueSchema).optional() }),
  z.object({ task: z.literal('feedback'), verdict: z.enum(['correct', 'partial', 'incorrect', 'noted', 'skipped']), feedback: z.string(), narration: z.string() }),
]);
export type TutorTurn = z.output<typeof tutorTurnSchema>;
export const lessonDetailSchema = z.object({
  lesson: lessonSchema,
  parts: z.array(partSchema),
  draft: draftSchema.nullable(),
  diagrams: z.array(diagramSchema).default([]),
  courseAudience: audienceSchema.default(EMPTY_AUDIENCE),
  canEdit: z.boolean().catch(true),
});

export type Course = z.output<typeof courseSchema>;
export type LessonDetail = z.output<typeof lessonDetailSchema>;
export type Lesson = z.output<typeof lessonSchema>;
export type Part = z.output<typeof partSchema>;
export type CourseDocument = z.output<typeof documentSchema>;
export type LessonRef = Lesson['references'][number];
export type SourceMode = 'general' | 'references_only' | 'references_and_general';

export const ASSESSMENT_Q_TYPES = ['multiple_choice', 'true_false', 'short_answer', 'essay'] as const;
export type AssessmentQType = (typeof ASSESSMENT_Q_TYPES)[number];
export const assessmentSchema = z.object({
  id: z.uuid(),
  courseId: z.uuid(),
  lessonId: z.uuid(),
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

/** Live tutor session (preview today). Student-safe: no answer keys, rubrics or upcoming parts. */
/** `cues`: where in the message text each highlight starts (character offsets), in speaking order. */
const sessionHighlight = z.object({
  diagramId: z.string().nullable(),
  nodes: z.array(z.string()),
  edges: z.array(z.string()),
  cues: z.array(z.object({ at: z.number().int(), nodes: z.array(z.string()), edges: z.array(z.string()) })).default([]),
});
export const learningSessionSchema = z.object({
  id: z.uuid(),
  /** Narration voice the admin chose: Gemini TTS through the backend, or the device's own voice. */
  voice: z.enum(['gemini', 'browser']).catch('browser'),
  kind: z.enum(['preview', 'student']),
  status: z.enum(['active', 'finished']),
  /** 'part': a single-part preview that ends after that part. */
  scope: z.enum(['lesson', 'part']),
  version: z.number(),
  courseTitle: z.string(),
  language: z.enum(['ar', 'en']),
  lesson: z.object({ id: z.uuid(), title: z.string(), index: z.number(), count: z.number() }),
  part: z
    .object({
      index: z.number(),
      total: z.number(),
      title: z.string(),
      type: z.string(),
      question: z.string().nullable(),
      options: z.array(z.object({ id: z.string(), text: z.string() })).nullable(),
      visuals: z.array(visualSchema),
      /** Spoken script for this part (Arabic: fully vocalised). Absent on older backends. */
      narration: z.string().catch(''),
      diagramFocus: sessionHighlight.nullable(),
      video: z
        .object({ id: z.uuid(), required: z.boolean(), hasCaptions: z.boolean(), position: z.number(), completed: z.boolean(), failed: z.boolean() })
        .nullable()
        .catch(null),
    })
    .nullable(),
  /** The part is done and its video is showing; Continue / Skip moves on. */
  videoStage: z.boolean().catch(false),
  /** Course outline: lesson ids, titles and part titles only (no content or answers). */
  syllabus: z.array(z.object({ id: z.uuid(), title: z.string(), parts: z.array(z.string()) })),
  attempts: z.number(),
  maxAttempts: z.number(),
  askLimit: z.number().int().catch(20),
  asksUsed: z.number().int().catch(0),
  diagrams: z.array(diagramSchema),
  messages: z.array(
    z.object({ id: z.uuid(), role: z.enum(['tutor', 'learner']), text: z.string(), lessonId: z.uuid(), partIndex: z.number(), highlights: sessionHighlight.nullable(), illustration: z.boolean().catch(false), finished: z.boolean().catch(false), practice: z.object({ status: z.enum(['writing', 'ready', 'failed']), assignmentId: z.uuid().nullable() }).nullable().catch(null), check: z.object({ kind: z.enum(['choice', 'yes_no', 'text', 'clear', 'next']), options: z.array(z.object({ id: z.string(), text: z.string() })) }).nullable().catch(null), createdAt: date }),
  ),
});
export type LearningSession = z.output<typeof learningSessionSchema>;

export const NOTE_ITEM_KINDS = ['note', 'part', 'diagram', 'chart', 'image', 'page'] as const;
export const lessonNotesSchema = z.object({
  text: z.string(),
  items: z.array(z.object({ id: z.uuid(), kind: z.enum(NOTE_ITEM_KINDS), title: z.string(), text: z.string(), svg: z.string().max(700_000).optional() })),
});
export type LessonNotes = z.output<typeof lessonNotesSchema>;
export type NoteItem = LessonNotes['items'][number];

/** A teaching part's video (teacher view). */
export const partVideoSchema = z.object({
  id: z.uuid(),
  partKey: z.string(),
  fileName: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number(),
  required: z.boolean(),
  hasCaptions: z.boolean(),
  status: z.enum(['uploading', 'ready']),
  receivedBytes: z.number(),
  chunkBytes: z.number().optional(),
});
export type PartVideo = z.output<typeof partVideoSchema>;
export const partVideoListSchema = z.object({ items: z.array(partVideoSchema) });
export const VIDEO_ACCEPT = 'video/mp4,video/webm,.mp4,.webm,.m4v,.mov';
