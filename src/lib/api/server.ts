import 'server-only';
import type { z } from 'zod';
import { serverEnv } from '@/lib/server-env';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(`API request failed: ${status} ${code}`);
    this.name = 'ApiError';
  }
}

/**
 * The single way server code calls the Mo3alimi backend.
 * - Response is validated against `schema` (never trust the wire, even our own API).
 * - Defaults to no-store: per-user data must never land in a shared cache.
 * - Refuses to leave the configured API origin (SSRF guard).
 */
export async function apiFetch<S extends z.ZodType>(
  path: `/${string}`,
  schema: S,
  init: RequestInit = {},
  baseUrl: string = serverEnv.API_BASE_URL,
): Promise<z.output<S>> {
  const url = new URL(path, baseUrl);
  if (url.origin !== new URL(baseUrl).origin) throw new Error('apiFetch: path escapes API origin');

  const headers = new Headers(init.headers);
  headers.set('accept', 'application/json');

  const res = await fetch(url, {
    cache: 'no-store',
    ...init,
    headers,
    signal: init.signal ?? AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: { code?: string } } | null;
    throw new ApiError(res.status, body?.error?.code ?? 'UNKNOWN');
  }
  const text = await res.text();
  return schema.parse(text ? JSON.parse(text) : undefined);
}
