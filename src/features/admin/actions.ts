'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { ApiError } from '@/lib/api/server';
import { authedFetch } from '@/lib/session';

// Server Actions are public endpoints: validate input here; the backend enforces admin-only access.
const modelKey = z.enum(['gemini-flash', 'gpt-sol']);

export interface ModelActionState {
  key?: string;
  code?: string;
  ok?: boolean;
}

export async function testModelAction(_: ModelActionState, fd: FormData): Promise<ModelActionState> {
  const key = modelKey.safeParse(fd.get('key'));
  if (!key.success) return { code: 'VALIDATION_ERROR' };
  try {
    const r = await authedFetch(`/api/v1/admin/ai/models/${key.data}/test`, z.object({ ok: z.boolean(), code: z.string() }), { method: 'POST' });
    return { key: key.data, ...r };
  } catch (e) {
    return { key: key.data, ok: false, code: e instanceof ApiError ? e.code : 'UNKNOWN' };
  }
}

export async function activateModelAction(_: ModelActionState, fd: FormData): Promise<ModelActionState> {
  const key = modelKey.safeParse(fd.get('key'));
  if (!key.success) return { code: 'VALIDATION_ERROR' };
  try {
    await authedFetch('/api/v1/admin/ai/active-model', z.unknown(), {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key: key.data }),
    });
  } catch (e) {
    return { key: key.data, ok: false, code: e instanceof ApiError ? e.code : 'UNKNOWN' };
  }
  revalidatePath('/[lang]/admin/ai-models', 'page');
  return { key: key.data, ok: true, code: 'ACTIVATED' };
}

export async function setUserDisabledAction(fd: FormData) {
  const input = z.object({ id: z.uuid(), disabled: z.enum(['true', 'false']) }).safeParse({ id: fd.get('id'), disabled: fd.get('disabled') });
  if (!input.success) return;
  await authedFetch(`/api/v1/admin/users/${input.data.id}`, z.unknown(), {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ disabled: input.data.disabled === 'true' }),
  }).catch(() => undefined); // ponytail: silent failure; the list reflects the real state after revalidate
  revalidatePath('/[lang]/admin/users', 'page');
}

/** Grants a role (e.g. organization); the backend refuses admin accounts, audits it and ends the user's sessions. */
export async function setUserRoleAction(fd: FormData) {
  const input = z.object({ id: z.uuid(), role: z.enum(['teacher', 'student', 'organization']) }).safeParse({ id: fd.get('id'), role: fd.get('role') });
  if (!input.success) return;
  await authedFetch(`/api/v1/admin/users/${input.data.id}`, z.unknown(), {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ role: input.data.role }),
  }).catch(() => undefined); // ponytail: silent failure; the list reflects the real state after revalidate
  revalidatePath('/[lang]/admin/users', 'page');
}

const voiceEngine = z.enum(['gemini', 'browser']);

/** Narration voice for lessons; the backend checks admin role, validates and audit-logs the change. */
export async function setVoiceEngineAction(_: ModelActionState, fd: FormData): Promise<ModelActionState> {
  const engine = voiceEngine.safeParse(fd.get('engine'));
  if (!engine.success) return { code: 'VALIDATION_ERROR' };
  try {
    await authedFetch('/api/v1/admin/ai/voice', z.unknown(), {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ engine: engine.data }),
    });
  } catch (e) {
    return { key: engine.data, ok: false, code: e instanceof ApiError ? e.code : 'UNKNOWN' };
  }
  revalidatePath('/[lang]/admin/ai-models', 'page');
  return { key: engine.data, ok: true, code: 'SAVED' };
}
