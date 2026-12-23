// @vitest-environment node
import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { negotiateLocale } from './i18n/config';
import { buildCsp, proxy } from './proxy';

const req = (path: string, headers: Record<string, string> = {}) =>
  new NextRequest(new URL(path, 'http://localhost:3000'), { headers });

describe('proxy', () => {
  it('redirects unlocalized paths using Accept-Language, keeping path and query', () => {
    const res = proxy(req('/courses?x=1', { 'accept-language': 'en-US,en;q=0.9' }));
    expect(res.headers.get('location')).toBe('http://localhost:3000/en/courses?x=1');
  });

  it('defaults to Arabic', () => {
    expect(proxy(req('/')).headers.get('location')).toBe('http://localhost:3000/ar');
  });

  it('sets a unique nonce CSP on localized pages', () => {
    const a = proxy(req('/ar')).headers.get('content-security-policy') ?? '';
    const b = proxy(req('/ar')).headers.get('content-security-policy') ?? '';
    expect(a).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
    expect(a).toContain("frame-ancestors 'none'");
    expect(a).not.toEqual(b);
  });
});

describe('buildCsp', () => {
  it('never allows unsafe-inline scripts or unsafe-eval in production', () => {
    const csp = buildCsp('n', false);
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/);
    expect(csp).toContain("object-src 'none'");
    // Media only from this origin or in-page blobs (narration clips), never remote or data: sources.
    expect(csp).toMatch(/media-src 'self' blob:(;|$)/);
  });
});

describe('negotiateLocale', () => {
  it.each([
    [null, 'ar'],
    ['fr-FR,en;q=0.8', 'en'],
    ['ar-EG', 'ar'],
    ['de', 'ar'],
  ])('%s -> %s', (header, expected) => {
    expect(negotiateLocale(header)).toBe(expected);
  });
});
