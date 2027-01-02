// @vitest-environment node
import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { negotiateLocale } from './i18n/config';
import { chatSocketOrigin } from './lib/chat-socket-origin';
import { buildCsp, mediaOrigin, proxy } from './proxy';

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
    expect(csp).toMatch(/img-src 'self' blob: data:(;|$)/);
  });

  it('lets the browser reach only the chat socket’s backend, over https/wss (http only for localhost)', () => {
    expect(buildCsp('n', false)).toMatch(/connect-src 'self';/);
    expect(buildCsp('n', false, undefined, 'https://api.mo3alimi.test')).toMatch(/connect-src 'self' https:\/\/api\.mo3alimi\.test wss:\/\/api\.mo3alimi\.test;/);
    expect(chatSocketOrigin('https://api.mo3alimi.test/some/path')).toBe('https://api.mo3alimi.test');
    expect(chatSocketOrigin('http://localhost:4000')).toBe('http://localhost:4000');
    for (const bad of [undefined, '', 'http://api.mo3alimi.test', 'ws://x.test', "https://x.com; script-src *", 'javascript:alert(1)']) expect(chatSocketOrigin(bad)).toBeUndefined();
  });

  it('adds only the configured bucket origin to img-src', () => {
    expect(buildCsp('n', false, 'https://acct.r2.cloudflarestorage.com')).toMatch(/img-src 'self' blob: data: https:\/\/acct\.r2\.cloudflarestorage\.com;/);
    expect(mediaOrigin('https://acct.r2.cloudflarestorage.com/courses')).toBe('https://acct.r2.cloudflarestorage.com');
    expect(mediaOrigin('https://pub-x.r2.dev/, https://acct.r2.cloudflarestorage.com, http://bad.example')).toBe('https://pub-x.r2.dev https://acct.r2.cloudflarestorage.com');
    for (const bad of [undefined, '', 'http://acct.r2.cloudflarestorage.com', "https://x.com; script-src *", 'javascript:alert(1)']) expect(mediaOrigin(bad)).toBeUndefined();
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
