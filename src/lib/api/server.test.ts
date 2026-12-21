// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

vi.mock('server-only', () => ({}));
const { apiFetch, ApiError } = await import('./server');

const base = 'http://api.internal:4000';
afterEach(() => vi.unstubAllGlobals());

describe('apiFetch', () => {
  it('refuses paths that escape the API origin', async () => {
    await expect(apiFetch('//evil.test/x', z.unknown(), {}, base)).rejects.toThrow(/escapes API origin/);
  });

  it('validates the response and defaults to no-store', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => Response.json({ status: 'ok', extra: 1 }));
    vi.stubGlobal('fetch', fetchMock);
    const data = await apiFetch('/health/live', z.object({ status: z.literal('ok') }), {}, base);
    expect(data).toEqual({ status: 'ok' });
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({ cache: 'no-store' });
  });

  it('throws ApiError with the backend error code', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ error: { code: 'FORBIDDEN' } }, { status: 403 }));
    await expect(apiFetch('/x', z.unknown(), {}, base)).rejects.toEqual(new ApiError(403, 'FORBIDDEN'));
  });

  it('rejects responses that do not match the schema', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ status: 'nope' }));
    await expect(apiFetch('/x', z.object({ status: z.literal('ok') }), {}, base)).rejects.toThrow();
  });
});
