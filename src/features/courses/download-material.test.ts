import { describe, expect, it, vi } from 'vitest';
import { exportSrc, fittedDataUrl, visualNoteSvg, isSafeSvg, isSameOriginSrc, originalImage, panelToSvg, safeDownloadName } from './download-material';

describe('safeDownloadName', () => {
  it('keeps letters and drops path characters', () => {
    expect(safeDownloadName('Inertia / force', 'png')).toBe('Inertia  force.png');
    expect(safeDownloadName('../secret', 'svg')).toBe('secret.svg');
    expect(safeDownloadName('   ', 'txt')).toBe('download.txt');
  });
});

describe('isSameOriginSrc', () => {
  it('accepts same-origin paths and rejects other hosts', () => {
    expect(isSameOriginSrc('/api/v1/documents/1/units/0/image', 'http://localhost:3000')).toBe(true);
    expect(isSameOriginSrc('https://evil.example/x.png', 'http://localhost:3000')).toBe(false);
    expect(isSameOriginSrc('javascript:alert(1)', 'http://localhost:3000')).toBe(false);
  });
});

describe('originalImage', () => {
  it('keeps a page photo and ignores charts drawn as SVG', () => {
    const page = document.createElement('div');
    page.innerHTML = '<img src="/api/v1/documents/1/units/0/image" alt="">';
    expect(originalImage(page)?.getAttribute('src')).toContain('/units/0/image');
    const chart = document.createElement('div');
    chart.innerHTML = '<div class="recharts-wrapper"><svg></svg></div>';
    expect(originalImage(chart)).toBeNull();
  });
});

describe('isSafeSvg', () => {
  const ok = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="#000"/></svg>';
  it('accepts a plain drawing and rejects scriptable markup', () => {
    expect(isSafeSvg(ok)).toBe(true);
    expect(isSafeSvg(`<svg><script>alert(1)</script></svg>`)).toBe(false);
    expect(isSafeSvg(`<svg><image href="x" onerror="alert(1)"/></svg>`)).toBe(false);
    expect(isSafeSvg(`<svg><a href="javascript:alert(1)"></a></svg>`)).toBe(false);
    expect(isSafeSvg('<div>not svg</div>')).toBe(false);
  });
});

describe('panelToSvg', () => {
  it('keeps a chart as SVG instead of wrapping the page', async () => {
    const root = document.createElement('div');
    root.innerHTML = '<div class="recharts-wrapper"><svg width="12" height="8"><rect width="12" height="8" fill="#111"/></svg></div>';
    document.body.append(root);
    const svg = await panelToSvg(root);
    expect(svg).toContain('<svg');
    expect(svg).toContain('rect');
    expect(svg).not.toContain('foreignObject');
    expect(isSafeSvg(svg)).toBe(true);
    root.remove();
  });

  it('wraps a text page as an SVG image', async () => {
    const root = document.createElement('div');
    Object.defineProperty(root, 'offsetWidth', { value: 80 });
    Object.defineProperty(root, 'offsetHeight', { value: 40 });
    root.innerHTML = '<p>Hello</p>';
    document.body.append(root);
    const svg = await panelToSvg(root);
    expect(svg).toContain('foreignObject');
    expect(svg).toContain('Hello');
    expect(isSafeSvg(svg)).toBe(true);
    root.remove();
  });
});

describe('exportSrc', () => {
  it('reads an R2-hosted picture from its same-origin copy, so notes and downloads keep the image', () => {
    const img = document.createElement('img');
    img.src = 'https://acct.r2.cloudflarestorage.com/courses/c/documents/d.png?X-Amz-Signature=x';
    img.dataset.exportSrc = '/api/v1/documents/d/units/1/image';
    expect(isSameOriginSrc(exportSrc(img), window.location.origin)).toBe(true);
    delete img.dataset.exportSrc;
    expect(exportSrc(img)).toContain('r2.cloudflarestorage.com');
  });
});

describe('fittedDataUrl', () => {
  it('keeps a small picture as it is and re-encodes a large one as a smaller JPEG', async () => {
    const small = new Blob([new Uint8Array(10)], { type: 'image/png' });
    expect(await fittedDataUrl(small, 1000)).toMatch(/^data:image\/png;base64,/);

    const big = new Blob([new Uint8Array(3000)], { type: 'image/png' });
    vi.stubGlobal('createImageBitmap', async () => ({ width: 3200, height: 1600 }));
    const sizes: number[] = [];
    const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ fillRect() {}, drawImage() {} } as unknown as CanvasRenderingContext2D);
    const enc = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(function (this: HTMLCanvasElement) {
      sizes.push(this.width);
      return this.width > 1200 ? `data:image/jpeg;base64,${'a'.repeat(5000)}` : 'data:image/jpeg;base64,small';
    });
    expect(await fittedDataUrl(big, 1000)).toBe('data:image/jpeg;base64,small');
    expect(sizes).toEqual([1600, 1200]); // stepped down until it fits
    spy.mockRestore();
    enc.mockRestore();
    vi.unstubAllGlobals();
  });
});

describe('visualNoteSvg', () => {
  it('reads a part picture through the same-origin units route and wraps it as a safe note SVG', async () => {
    const fetch = vi.fn<(url: string) => Promise<{ ok: boolean; blob: () => Promise<Blob> }>>(async () => ({ ok: true, blob: async () => new Blob([new Uint8Array(10)], { type: 'image/png' }) }));
    vi.stubGlobal('fetch', fetch);
    vi.stubGlobal('createImageBitmap', async () => ({ width: 3200, height: 1600 }));
    const svg = await visualNoteSvg({ documentId: 'd1', unit: 2 });
    expect(fetch.mock.calls[0]?.[0]).toBe('/api/v1/documents/d1/units/2/image');
    expect(svg).toMatch(/^<svg [^>]*width="1600" height="800"[^>]*><image href="data:image\/png;base64,/);
    expect(isSafeSvg(svg)).toBe(true);
    vi.unstubAllGlobals();
  });
});

describe('panelToSvg with the tutor picture', () => {
  it('reads an in-page blob: picture from the loaded image, never with fetch (CSP connect-src blocks blob:)', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    vi.stubGlobal('createImageBitmap', async () => ({ width: 10, height: 10 }));
    const ctx = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage() {}, fillRect() {} } as unknown as CanvasRenderingContext2D);
    const toBlob = vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => {
      cb(new Blob([new Uint8Array(8)], { type: 'image/png' }));
    });
    const root = document.createElement('div');
    const img = document.createElement('img');
    img.src = `blob:${window.location.origin}/picture-1`;
    Object.defineProperty(img, 'complete', { value: true });
    Object.defineProperty(img, 'naturalWidth', { value: 10 });
    Object.defineProperty(img, 'naturalHeight', { value: 10 });
    root.append(img);
    const svg = await panelToSvg(root, 700_000);
    expect(fetch).not.toHaveBeenCalled();
    expect(svg).toContain('<image href="data:image/png;base64,');
    ctx.mockRestore();
    toBlob.mockRestore();
    vi.unstubAllGlobals();
  });
});
