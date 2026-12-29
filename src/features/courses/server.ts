import 'server-only';
import { CERTIFICATE_TEMPLATES, type CertLabels } from './certificate';
import { getDictionary } from '@/i18n/get-dictionary';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { z } from 'zod';
import { ApiError } from '@/lib/api/server';
import { authedFetch } from '@/lib/session';
import { catalogSchema, invitesSchema, learningListSchema, membersSchema, overviewSchema, profileSchema } from './community';
import { assessmentDetailSchema, assessmentListSchema, courseDetailSchema, courseSchema, lessonDetailSchema, voiceSchema } from './types';

/** 404 from the backend (not found or not owned) becomes the page's not-found. */
async function or404<T>(p: Promise<T>): Promise<T> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound();
    throw e;
  }
}

export const listCourses = (limit = 50) => authedFetch(`/api/v1/courses?limit=${limit}`, z.object({ items: z.array(courseSchema), nextCursor: z.string().nullable() }));
export const getCourse = (id: string) => or404(authedFetch(`/api/v1/courses/${encodeURIComponent(id)}`, courseDetailSchema));
export const getLesson = (id: string) => or404(authedFetch(`/api/v1/lessons/${encodeURIComponent(id)}`, lessonDetailSchema));
export const getAssessment = (id: string) => or404(authedFetch(`/api/v1/assessments/${encodeURIComponent(id)}`, assessmentDetailSchema));
/** The caller's own voice status; a failure only hides the voice options, it never breaks the page. */
export const getVoice = () => authedFetch('/api/v1/voice', voiceSchema).catch(() => ({ available: false, voice: null }));
export const listCourseAssessments = (courseId: string) => or404(authedFetch(`/api/v1/courses/${encodeURIComponent(courseId)}/assessments`, assessmentListSchema));

/* community: Explore, joining, profiles (the backend decides what each caller may see) */
export const getCatalog = (opts: { cursor?: string; templates?: boolean }) => {
  const q = new URLSearchParams();
  if (opts.cursor) q.set('cursor', opts.cursor);
  if (opts.templates) q.set('templates', '1');
  return or404(authedFetch(`/api/v1/catalog?${q.toString()}`, catalogSchema));
};
// Per request (React cache): a course's layout and page share one call; never across users or requests.
export const getOverview = cache((id: string) => or404(authedFetch(`/api/v1/courses/${encodeURIComponent(id)}/overview`, overviewSchema)));
export const getMembers = (id: string) => or404(authedFetch(`/api/v1/courses/${encodeURIComponent(id)}/members`, membersSchema));
export const getMyLearning = () => authedFetch('/api/v1/me/learning', learningListSchema);
export const getMyInvites = () => authedFetch('/api/v1/me/invites', invitesSchema);
export const getProfile = (id: string) => or404(authedFetch(`/api/v1/profiles/${encodeURIComponent(id)}`, profileSchema));

const certificateSchema = z.object({ template: z.enum(CERTIFICATE_TEMPLATES).catch('classic'), number: z.string(), learner: z.string(), course: z.string(), publisher: z.string(), lessons: z.number(), completedAt: z.coerce.date() });
/** Learners who got the course's certificate and those still learning (course managers only), plus who signs it. */
export const getCertStats = (courseId: string) => or404(authedFetch(`/api/v1/courses/${encodeURIComponent(courseId)}/certificate-stats`, z.object({ issued: z.number(), learning: z.number(), teacher: z.string() })));
/** Certificate labels in both languages: some designs always show English and Arabic. */
export const getCertLabels = async (): Promise<CertLabels> => {
  const [en, ar] = await Promise.all([getDictionary('en'), getDictionary('ar')]);
  return { en: en.community.certificate, ar: ar.community.certificate };
};
/** The caller's own completion certificate; 404 until they finish the course. */
export const getCertificate = (courseId: string) => or404(authedFetch(`/api/v1/me/certificates/${encodeURIComponent(courseId)}`, certificateSchema));
