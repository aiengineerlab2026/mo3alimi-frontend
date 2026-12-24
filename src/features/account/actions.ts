'use server';

import { refresh } from 'next/cache';
import { z } from 'zod';
import { ApiError, apiFetch } from '@/lib/api/server';
import { getToken } from '@/lib/session';
import { profileSchema } from './schemas';

export interface AccountState {
  error?: string; // error code, translated by the form
  ok?: number; // bumps on each success so the form can reset
}


const str = (fd: FormData, k: string) => String(fd.get(k) ?? '');
const codeOf = (e: unknown) => {
  if (e instanceof ApiError) return e.status === 429 ? 'RATE_LIMITED' : e.code;
  throw e;
};

// Public endpoints: the session is forwarded and the backend validates and authorizes everything.
async function send<S extends z.ZodType>(method: 'PATCH' | 'POST', path: `/${string}`, body: unknown, schema: S) {
  const token = await getToken();
  if (!token) throw new ApiError(401, 'UNAUTHENTICATED');
  return apiFetch(path, schema, {
    method,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
}

export async function updateProfileAction(prev: AccountState, fd: FormData): Promise<AccountState> {
  const currentPassword = str(fd, 'currentPassword');
  try {
    await send('PATCH', '/api/v1/auth/profile', { displayName: str(fd, 'displayName'), email: str(fd, 'email'), ...(currentPassword ? { currentPassword } : {}) }, profileSchema);
    refresh(); // the shell shows the name too
    return { ok: (prev.ok ?? 0) + 1 };
  } catch (e) {
    return { error: codeOf(e) };
  }
}

export async function changePasswordAction(prev: AccountState, fd: FormData): Promise<AccountState> {
  try {
    await send('POST', '/api/v1/auth/password', { currentPassword: str(fd, 'currentPassword'), newPassword: str(fd, 'password') }, z.unknown());
    return { ok: (prev.ok ?? 0) + 1 };
  } catch (e) {
    return { error: codeOf(e) };
  }
}
