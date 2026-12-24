import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useNarrator } from './narration';

afterEach(() => vi.unstubAllGlobals());

it('plays the prefetched Gemini clip instead of aborting it and falling back to the device voice', async () => {
  const signals: AbortSignal[] = [];
  vi.stubGlobal('fetch', vi.fn((_u: string, init: RequestInit) => {
    signals.push(init.signal as AbortSignal);
    return new Promise<Response>((resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      const res = { ok: true, headers: new Headers({ 'content-type': 'audio/wav' }), blob: async () => new Blob(['RIFF']) };
      setTimeout(() => resolve(res as unknown as Response), 0);
    });
  }));
  URL.createObjectURL = () => 'blob:x';
  vi.stubGlobal('Audio', class {
    src = '';
    duration = 0;
    onended: (() => void) | null = null;
    play() { setTimeout(() => this.onended?.(), 0); return Promise.resolve(); }
    pause() {}
  });
  const { result } = renderHook(() => useNarrator('/speech'));
  const n = result.current.get()!;
  const opts = { lang: 'en' as const, server: true, rate: 1 };
  n.prefetch?.('Hello there.', opts);
  let r = '';
  await act(async () => { r = await n.speak('Hello there.', opts); });
  expect(r).toBe('ended');
  expect(signals.some((s) => s.aborted)).toBe(false);
  expect(result.current.serverFailed).toBe(false);
});
