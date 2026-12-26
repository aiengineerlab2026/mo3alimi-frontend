'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { isLocale, type Locale } from '@/i18n/config';
import { ApiError, apiFetch } from '@/lib/api/server';
import { clearSessionCookie, getToken, homeFor, setSessionCookie, userSchema } from '@/lib/session';

export interface FormState {
  error?: string; // error code, translated by the form
  ok?: boolean;
}

const sessionSchema = z.object({ token: z.string(), expiresAt: z.string(), user: userSchema });
const langOf = (fd: FormData): Locale => {
  const l = String(fd.get('lang') ?? '');
  return isLocale(l) ? l : 'ar';
};
const str = (fd: FormData, k: string) => String(fd.get(k) ?? '');
const codeOf = (e: unknown) => {
  if (e instanceof ApiError) return e.status === 429 ? 'RATE_LIMITED' : e.code;
  throw e;
};
const post = <S extends z.ZodType = z.ZodUnknown>(path: `/${string}`, body: unknown, schema?: S, token?: string): Promise<z.output<S>> =>
  apiFetch(path, schema ?? z.unknown(), {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  }) as Promise<z.output<S>>;

// Each action validates on the server via the backend's schemas; the backend is the authority.

export async function loginAction(_: FormState, fd: FormData): Promise<FormState> {
  const lang = langOf(fd);
  let session: z.infer<typeof sessionSchema>;
  try {
    session = await post('/api/v1/auth/login', { username: str(fd, 'username'), password: str(fd, 'password') }, sessionSchema);
  } catch (e) {
    return { error: codeOf(e) };
  }
  await setSessionCookie(session.token, session.expiresAt);
  redirect(session.user.mustChangePassword ? `/${lang}/change-password` : homeFor(lang, session.user.role));
}

export async function registerAction(_: FormState, fd: FormData): Promise<FormState> {
  const lang = langOf(fd);
  let session: z.infer<typeof sessionSchema>;
  try {
    session = await post(
      '/api/v1/auth/register',
      { role: str(fd, 'role'), username: str(fd, 'username'), email: str(fd, 'email'), displayName: str(fd, 'displayName'), password: str(fd, 'password'), locale: lang, grade: str(fd, 'grade') },
      sessionSchema,
    );
  } catch (e) {
    return { error: codeOf(e) };
  }
  await setSessionCookie(session.token, session.expiresAt);
  redirect(homeFor(lang, session.user.role));
}

export async function logoutAction(fd: FormData) {
  const token = await getToken();
  if (token) await post('/api/v1/auth/logout', {}, z.unknown(), token).catch(() => undefined);
  await clearSessionCookie();
  redirect(`/${langOf(fd)}/login`);
}

export async function forgotPasswordAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    await post('/api/v1/auth/password-reset/request', { email: str(fd, 'email') });
  } catch (e) {
    return { error: codeOf(e) };
  }
  return { ok: true };
}

export async function resetPasswordAction(_: FormState, fd: FormData): Promise<FormState> {
  try {
    await post('/api/v1/auth/password-reset/confirm', { token: str(fd, 'token'), newPassword: str(fd, 'password') });
  } catch (e) {
    return { error: codeOf(e) };
  }
  return { ok: true };
}

export async function changePasswordAction(_: FormState, fd: FormData): Promise<FormState> {
  const token = await getToken();
  if (!token) redirect(`/${langOf(fd)}/login`);
  try {
    await post('/api/v1/auth/password', { currentPassword: str(fd, 'currentPassword'), newPassword: str(fd, 'password') }, z.unknown(), token);
  } catch (e) {
    return { error: codeOf(e) };
  }
  redirect(`/${langOf(fd)}`);
}
