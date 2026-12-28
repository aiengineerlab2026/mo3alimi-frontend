import type { z } from 'zod';

export class ClientApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(code);
  }
}

/**
 * Browser → same-origin BFF (/api/v1/…), which adds the session and forwards to the backend.
 * Responses are validated; the backend authorizes every call.
 */
async function fail(res: Response): Promise<never> {
  const body = (await res.json().catch(() => null)) as { error?: { code?: string } } | null;
  throw new ClientApiError(res.status, body?.error?.code ?? (res.status === 413 ? 'FILE_TOO_LARGE' : 'UNKNOWN'));
}

/** Sends a file as the raw request body; the backend checks type by content, size and ownership. */
export async function bffUpload<S extends z.ZodType>(path: `/${string}`, schema: S, file: File, method: 'POST' | 'PUT' = 'POST'): Promise<z.output<S>> {
  const res = await fetch(`/api/v1${path}`, {
    method,
    headers: { accept: 'application/json', 'content-type': 'application/octet-stream', 'x-file-name': encodeURIComponent(file.name) },
    body: file,
    cache: 'no-store',
  });
  if (!res.ok) return fail(res);
  return schema.parse(await res.json());
}

export async function bff<S extends z.ZodType>(path: `/${string}`, schema: S, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<z.output<S>> {
  const res = await fetch(`/api/v1${path}`, {
    method: init.method ?? 'GET',
    headers: { accept: 'application/json', ...(init.body === undefined ? {} : { 'content-type': 'application/json' }), ...init.headers },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: 'no-store',
  });
  if (!res.ok) return fail(res);
  const text = await res.text();
  return schema.parse(text ? JSON.parse(text) : undefined);
}

/** POSTs JSON and returns the image the backend sent back as a File (the caller checks its type and size). */
export async function bffImage(path: `/${string}`, body: unknown, name: string): Promise<File> {
  const res = await fetch(`/api/v1${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
  if (!res.ok) return fail(res);
  const blob = await res.blob();
  return new File([blob], name, { type: blob.type });
}
