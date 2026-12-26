import 'server-only';
import { notFound } from 'next/navigation';
import { ApiError } from '@/lib/api/server';
import { authedFetch } from '@/lib/session';
import { contactsSchema, conversationSchema, exerciseListSchema, exerciseSchema, myExercisesSchema, notificationsSchema, threadsSchema } from './schemas';

async function or404<T>(p: Promise<T>): Promise<T> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 400)) notFound();
    throw e;
  }
}

const id = (x: string) => encodeURIComponent(x);
export const listExercises = () => authedFetch('/api/v1/exercises', exerciseListSchema);
export const getExercise = (exerciseId: string) => or404(authedFetch(`/api/v1/exercises/${id(exerciseId)}`, exerciseSchema));
export const getMyExercises = () => authedFetch('/api/v1/me/exercises', myExercisesSchema);
export const getNotifications = () => authedFetch('/api/v1/me/notifications', notificationsSchema);
export const getThreads = () => authedFetch('/api/v1/messages/threads', threadsSchema);
export const getContacts = () => authedFetch('/api/v1/messages/contacts', contactsSchema);
export const getConversation = (threadId: string) => or404(authedFetch(`/api/v1/messages/threads/${id(threadId)}`, conversationSchema));
