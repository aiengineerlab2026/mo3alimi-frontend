import 'server-only';
import { notFound } from 'next/navigation';
import { ApiError } from '@/lib/api/server';
import { authedFetch } from '@/lib/session';
import { attemptSchema, examListSchema, examOptionsSchema, examSchema, myExamsSchema, previewSchema, resultsSchema, reviewSchema, templatesSchema } from './schemas';

async function or404<T>(p: Promise<T>): Promise<T> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound();
    throw e;
  }
}
const id = (x: string) => encodeURIComponent(x);
export const listExams = () => authedFetch('/api/v1/exams', examListSchema);
export const listTemplates = () => authedFetch('/api/v1/exams/templates', templatesSchema);
export const getExam = (examId: string) => or404(authedFetch(`/api/v1/exams/${id(examId)}`, examSchema));
export const getPreview = (examId: string) => or404(authedFetch(`/api/v1/exams/${id(examId)}/preview`, previewSchema));
export const getResults = (examId: string) => or404(authedFetch(`/api/v1/exams/${id(examId)}/results`, resultsSchema));
export const getReview = (attemptId: string) => or404(authedFetch(`/api/v1/exam-attempts/${id(attemptId)}/review`, reviewSchema));
export const getMyExams = () => authedFetch('/api/v1/me/exams', myExamsSchema);
export const getAttempt = (attemptId: string) => or404(authedFetch(`/api/v1/exam-attempts/${id(attemptId)}`, attemptSchema));
export const getExamOptions = () => authedFetch('/api/v1/exams/options', examOptionsSchema);
