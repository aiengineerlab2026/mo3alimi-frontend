import 'server-only';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { ApiError } from '@/lib/api/server';
import { authedFetch } from '@/lib/session';
import { assessmentDetailSchema, assessmentListSchema, courseDetailSchema, courseSchema, sectionDetailSchema, voiceSchema } from './types';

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
export const getSection = (id: string) => or404(authedFetch(`/api/v1/sections/${encodeURIComponent(id)}`, sectionDetailSchema));
export const getAssessment = (id: string) => or404(authedFetch(`/api/v1/assessments/${encodeURIComponent(id)}`, assessmentDetailSchema));
/** The caller's own voice status; a failure only hides the voice options, it never breaks the page. */
export const getVoice = () => authedFetch('/api/v1/voice', voiceSchema).catch(() => ({ available: false, voice: null }));
export const listCourseAssessments = (courseId: string) => or404(authedFetch(`/api/v1/courses/${encodeURIComponent(courseId)}/assessments`, assessmentListSchema));
