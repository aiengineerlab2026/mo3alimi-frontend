import { z } from 'zod';

const role = z.enum(['admin', 'teacher', 'student', 'organization']);
const date = z.coerce.date();

/** A course as shown to people who don't own it: Explore, invitations, profiles. */
export const courseCardSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  description: z.string(),
  language: z.enum(['ar', 'en']),
  visibility: z.enum(['private', 'public']),
  logoAt: z.string().nullable(),
  bannerAt: z.string().nullable(),
  logoUrl: z.url({ protocol: /^https$/ }).nullable().catch(null),
  bannerUrl: z.url({ protocol: /^https$/ }).nullable().catch(null),
  lessonCount: z.number(),
  lessons: z.array(z.string()).catch([]),
  grade: z.string().catch(''),
  owner: z.object({ id: z.uuid(), displayName: z.string(), role }),
});
export type CourseCard = z.output<typeof courseCardSchema>;

export const progressSchema = z.object({
  status: z.enum(['not_started', 'active', 'finished']),
  lessonIndex: z.number(),
  lessonCount: z.number(),
  partIndex: z.number(),
  percent: z.number(),
  lastActiveAt: date.nullable(),
  /** Lesson evaluations: final once the lesson is finished, else provisional over its completed questions. */
  evaluations: z
    .array(z.object({ lessonId: z.uuid(), lessonIndex: z.number(), rating: z.enum(['excellent', 'very_good', 'good', 'fair']).nullable(), correct: z.number(), questions: z.number(), completedQuestions: z.number().catch(0), completedParts: z.number().catch(0), understoodParts: z.number().catch(0), advancedQuestions: z.number(), completed: z.boolean() }))
    .catch([]),
});
export type Progress = z.output<typeof progressSchema>;

export const catalogSchema = z.object({ items: z.array(courseCardSchema.extend({ joined: z.boolean(), isOwner: z.boolean() })), nextCursor: z.string().nullable() });
export const overviewSchema = courseCardSchema.extend({
  targetAudience: z.string(),
  updatedAt: z.string(),
  lessons: z.array(z.object({ id: z.uuid(), title: z.string(), summary: z.string(), parts: z.number(), partTitles: z.array(z.string()) })),
  isOwner: z.boolean(),
  joined: z.boolean(),
  invited: z.boolean(),
  canJoin: z.boolean(),
  canDuplicate: z.boolean(),
  progress: progressSchema.nullable(),
});
export type Overview = z.output<typeof overviewSchema>;
export const membersSchema = z.object({
  members: z.array(z.object({ userId: z.uuid(), displayName: z.string(), role, joinedAt: date, progress: progressSchema })),
  invites: z.array(z.object({ id: z.uuid(), userId: z.uuid(), displayName: z.string(), createdAt: date })),
});
export type Members = z.output<typeof membersSchema>;
export const invitesSchema = z.object({ items: z.array(z.object({ id: z.uuid(), createdAt: date, course: courseCardSchema })) });
export const learningListSchema = z.object({ items: z.array(courseCardSchema.extend({ profileVisible: z.boolean(), certificate: z.boolean().catch(true), progress: progressSchema })) });
const profileCourse = courseCardSchema.extend({ profileVisible: z.boolean() });
export const profileSchema = z.object({
  id: z.uuid(),
  displayName: z.string(),
  role,
  headline: z.string(),
  bio: z.string(),
  createdAt: date,
  own: z.boolean(),
  teaches: z.array(profileCourse),
  learns: z.array(profileCourse),
});
export type Profile = z.output<typeof profileSchema>;

/** "Lesson 2 of 5" / "Finished" / "Not started", from a dictionary with {s} and {sc}. */
export function progressText(p: Progress, t: { finished: string; notStarted: string; onLesson: string }) {
  if (p.status === 'finished') return t.finished;
  if (p.status === 'not_started') return t.notStarted;
  return t.onLesson.replace('{s}', String(p.lessonIndex + 1)).replace('{sc}', String(p.lessonCount));
}

/** Splits pasted text into lower-cased, de-duplicated emails (commas, semicolons, spaces or new lines). */
export function parseEmails(text: string) {
  const parts = [...new Set(text.split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter(Boolean))];
  const ok = (x: string) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(x);
  return { emails: parts.filter(ok), invalid: parts.filter((x) => !ok(x)) };
}
