import 'server-only';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { z } from 'zod';
import type { Locale } from '@/i18n/config';
import { ApiError, apiFetch } from '@/lib/api/server';

const isProd = process.env.NODE_ENV === 'production';
// __Host- prefix pins the cookie to this origin over HTTPS (production).
export const SESSION_COOKIE = isProd ? '__Host-m3s' : 'm3s';

export const userSchema = z.object({
  id: z.uuid(),
  username: z.string(),
  displayName: z.string(),
  role: z.enum(['admin', 'teacher', 'student', 'organization']),
  locale: z.string(),
  mustChangePassword: z.boolean(),
});
export type SessionUser = z.infer<typeof userSchema>;
export type Role = SessionUser['role'];

export async function getToken() {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

export async function setSessionCookie(token: string, expiresAt: string) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    expires: new Date(expiresAt),
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete(SESSION_COOKIE);
}

/** Server-verified user for this request (deduplicated per render). null when signed out or expired. */
export const getUser = cache(async (): Promise<SessionUser | null> => {
  const token = await getToken();
  if (!token) return null;
  try {
    return await apiFetch('/api/v1/auth/me', userSchema, { headers: { authorization: `Bearer ${token}` } });
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return null;
    throw e;
  }
});

// Admins land on their courses (library authoring); the platform overview stays in their menu.
export const homeFor = (lang: Locale, role: Role) => (role === 'admin' ? `/${lang}/teacher/courses` : `/${lang}/${role}`);

/**
 * UX gate for role areas. NOT a security boundary: the backend authorizes every request.
 */
export async function requireRole(lang: Locale, role: Role | readonly Role[] | 'any') {
  const user = await getUser();
  if (!user) redirect(`/${lang}/login`);
  if (user.mustChangePassword) redirect(`/${lang}/change-password`);
  const ok = role === 'any' || (typeof role === 'string' ? user.role === role : role.includes(user.role));
  if (!ok) redirect(homeFor(lang, user.role));
  return user;
}

/** Authenticated backend call from server code. */
export async function authedFetch<S extends z.ZodType>(path: `/${string}`, schema: S, init: RequestInit = {}) {
  const token = await getToken();
  const headers = new Headers(init.headers);
  if (token) headers.set('authorization', `Bearer ${token}`);
  return apiFetch(path, schema, { ...init, headers });
}
