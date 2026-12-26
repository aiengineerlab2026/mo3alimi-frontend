import { z } from 'zod';

const date = z.coerce.date();
const qType = z.enum(['multiple_choice', 'true_false', 'short_answer', 'essay']);
const option = z.object({ id: z.string(), text: z.string() });
const progressStatus = z.enum(['assigned', 'in_progress', 'completed']);
export type ProgressStatus = z.output<typeof progressStatus>;
const exerciseStatus = z.enum(['generating', 'draft', 'assigned', 'failed']);
export type ExerciseStatus = z.output<typeof exerciseStatus>;

/* teacher */
export const recipientsSchema = z.object({ courses: z.array(z.object({ courseId: z.uuid(), title: z.string(), learners: z.array(z.object({ id: z.uuid(), displayName: z.string() })) })) });
export type Recipients = z.output<typeof recipientsSchema>;
export const exerciseSchema = z.object({
  id: z.uuid(),
  courseId: z.uuid(),
  courseTitle: z.string(),
  language: z.enum(['ar', 'en']),
  title: z.string(),
  description: z.string(),
  focus: z.string(),
  status: exerciseStatus,
  lastError: z.string().nullable(),
  recipients: z.array(z.object({ id: z.uuid(), displayName: z.string() })),
  questions: z.array(z.object({ position: z.number(), type: qType, prompt: z.string(), options: z.array(option).nullable(), correctOptionId: z.string().nullable(), expectedAnswer: z.string().nullable(), rubric: z.string().nullable() })),
  assignments: z.array(
    z.object({
      id: z.uuid(),
      studentId: z.uuid(),
      displayName: z.string(),
      status: progressStatus,
      answered: z.number(),
      score: z.number().nullable(),
      updatedAt: date,
      answers: z.array(z.object({ position: z.number(), answer: z.string().nullable(), skipped: z.boolean(), score: z.number(), feedback: z.string(), aiJudged: z.boolean() })),
    }),
  ),
  assignedAt: date.nullable(),
  createdAt: date,
});
export type Exercise = z.output<typeof exerciseSchema>;
export const exerciseListSchema = z.object({
  items: z.array(z.object({ id: z.uuid(), title: z.string(), courseTitle: z.string(), status: exerciseStatus, learners: z.number(), started: z.number(), completed: z.number(), avgScore: z.number().nullable(), createdAt: date })),
});

/* learner */
const publicQuestion = z.object({ position: z.number(), type: qType, prompt: z.string(), options: z.array(option).nullable() });
export const learnerExerciseSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  courseTitle: z.string(),
  language: z.enum(['ar', 'en']),
  status: progressStatus,
  total: z.number(),
  currentIndex: z.number(),
  score: z.number().nullable(),
  answered: z.array(publicQuestion.extend({ answer: z.string().nullable(), skipped: z.boolean(), score: z.number(), feedback: z.string(), correctOptionId: z.string().nullable() })),
  current: publicQuestion.nullable(),
});
export type LearnerExercise = z.output<typeof learnerExerciseSchema>;
export const myExercisesSchema = z.object({
  items: z.array(z.object({ id: z.uuid(), title: z.string(), courseTitle: z.string(), status: progressStatus, currentIndex: z.number(), total: z.number(), score: z.number().nullable(), createdAt: date })),
});

/* notifications and messages */
export const notificationsSchema = z.object({
  items: z.array(z.object({ id: z.uuid(), kind: z.enum(['exercise_assigned', 'course_invite', 'message', 'organization_invite', 'course_assigned', 'class_invite']), targetId: z.uuid(), text: z.string(), read: z.boolean(), createdAt: date })),
  unread: z.number(),
});
export type NotificationItem = z.output<typeof notificationsSchema>['items'][number];
const role = z.enum(['admin', 'teacher', 'student', 'organization']);
export const threadSchema = z.object({
  id: z.uuid(),
  other: z.object({ id: z.string(), displayName: z.string(), role }),
  asTeacher: z.boolean(),
  lastMessage: z.object({ body: z.string(), mine: z.boolean(), createdAt: date }).nullable(),
  unread: z.boolean(),
  updatedAt: date,
});
export const threadsSchema = z.object({ items: z.array(threadSchema) });
export const conversationSchema = z.object({ thread: threadSchema, canWrite: z.boolean(), messages: z.array(z.object({ id: z.uuid(), body: z.string(), mine: z.boolean(), createdAt: date })) });
export type Conversation = z.output<typeof conversationSchema>;
const contact = z.object({ id: z.uuid(), displayName: z.string(), role, courses: z.array(z.string()) });
export const contactsSchema = z.object({ learners: z.array(contact), teachers: z.array(contact) });

/** Where a notification leads. */
export function notificationHref(lang: string, n: Pick<NotificationItem, 'kind' | 'targetId'>) {
  if (n.kind === 'exercise_assigned') return `/${lang}/exercises/${n.targetId}`;
  if (n.kind === 'course_invite') return `/${lang}/explore/${n.targetId}`;
  if (n.kind === 'organization_invite') return `/${lang}/organizations`;
  if (n.kind === 'class_invite') return `/${lang}/classes`;
  if (n.kind === 'course_assigned') return `/${lang}/teacher/courses/${n.targetId}`;
  return `/${lang}/messages/${n.targetId}`;
}

/** 0..1 score as a whole percent, for display. */
export const percent = (score: number | null) => (score === null ? null : Math.round(score * 100));
