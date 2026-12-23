import { describe, expect, it, vi } from 'vitest';
import { getCompanion, playCompanion, primeCompanion, setCompanion, setCompanionVideo } from './companion-view';
import { once } from './lesson-sync';
import { uploadChunks } from './video-upload';

const noWait = () => Promise.resolve();

describe('uploadChunks', () => {
  it('sends the file in order from the resume offset and reports progress', async () => {
    const file = new Blob(['abcdefghij']);
    const sent: [number, string][] = [];
    const progress: number[] = [];
    await uploadChunks({
      file,
      from: 2,
      chunkBytes: 4,
      put: async (offset, chunk) => {
        sent.push([offset, await chunk.text()]);
        return offset + chunk.size;
      },
      received: () => Promise.resolve(0),
      onProgress: (n) => progress.push(n),
      wait: noWait,
    });
    expect(sent).toEqual([
      [2, 'cdef'],
      [6, 'ghij'],
    ]);
    expect(progress.at(-1)).toBe(10);
  });

  it('after a failure resumes from what the server holds, without resending a chunk that arrived', async () => {
    const file = new Blob(['abcdefgh']);
    let server = 0;
    let failOnce = true;
    const put = vi.fn(async (offset: number, chunk: Blob) => {
      server = offset + chunk.size;
      // The chunk is stored but the answer is lost.
      if (offset === 0 && failOnce) {
        failOnce = false;
        throw new Error('network');
      }
      return server;
    });
    await uploadChunks({ file, from: 0, chunkBytes: 4, put, received: () => Promise.resolve(server), onProgress: () => undefined, wait: noWait });
    expect(put.mock.calls.map((c) => c[0])).toEqual([0, 4]);
  });

  it('gives up after too many failures in a row', async () => {
    const put = vi.fn(() => Promise.reject(new Error('down')));
    await expect(uploadChunks({ file: new Blob(['ab']), from: 0, chunkBytes: 4, put, received: () => Promise.resolve(0), onProgress: () => undefined, retries: 2, wait: noWait })).rejects.toThrow('down');
    expect(put).toHaveBeenCalledTimes(3);
  });
});

describe('once (highlights apply when audio starts, not when requested)', () => {
  it('runs on the first playback event only, and the fallback after the segment is a no-op', () => {
    const apply = vi.fn();
    const heard = once(apply);
    expect(apply).not.toHaveBeenCalled(); // audio requested, nothing heard yet
    heard(); // first word event
    heard(); // later word events
    heard(); // fallback after the segment ends
    expect(apply).toHaveBeenCalledTimes(1);
  });
});

describe('companion video', () => {
  it('survives priming with no diagrams and narration material changes, until cleared', () => {
    setCompanion(null);
    setCompanionVideo({ id: 'v1', hasCaptions: false, position: 0, onEvent: () => undefined });
    primeCompanion([]);
    playCompanion({ diagrams: [], focus: null, visuals: [], highlight: { nodes: [], edges: [] } });
    expect(getCompanion()?.video?.id).toBe('v1');
    setCompanionVideo(null);
    expect(getCompanion()?.video ?? null).toBeNull();
  });

  it('keeps a playing part without a chart or image when a section without diagrams primes the panel', () => {
    setCompanion(null);
    playCompanion({ diagrams: [], focus: null, visuals: [], highlight: { nodes: [], edges: [] } });
    primeCompanion([]);
    expect(getCompanion()).not.toBeNull();
    // An idle panel that still shows diagrams the section no longer has is cleared.
    setCompanion(null);
    primeCompanion([{ id: 'd', kind: 'flowchart', title: 'D', nodes: [], edges: [], chartType: 'bar', series: [], citedExcerpts: [] }]);
    primeCompanion([]);
    expect(getCompanion()).toBeNull();
  });
});
