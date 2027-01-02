import { NextResponse, type NextRequest } from 'next/server';
import { isLocale, negotiateLocale } from './i18n/config';
import { chatSocketOrigin, socketSources } from './lib/chat-socket-origin';

/**
 * The R2 courses bucket origins (server env MEDIA_ORIGIN, comma-separated: its public address for logos/banners and
 * its S3 endpoint for signed lesson-file links). https only; anything else is dropped.
 */
export function mediaOrigin(raw: string | undefined) {
  const origins = (raw ?? '')
    .split(',')
    .map((part) => {
      try {
        const u = new URL(part.trim());
        return u.protocol === 'https:' ? u.origin : null;
      } catch {
        return null;
      }
    })
    .filter((o): o is string => !!o);
  return origins.length ? origins.join(' ') : undefined;
}
const MEDIA_ORIGIN = mediaOrigin(process.env.MEDIA_ORIGIN);
// The backend the chat socket connects to (the one place the browser talks to the backend directly).
const SOCKET_ORIGIN = chatSocketOrigin(process.env.CHAT_SOCKET_ORIGIN ?? process.env.API_BASE_URL ?? 'http://localhost:4000');

/** `mediaOrigin`: the R2 courses bucket, the one remote origin images may load from (signed links). */
export function buildCsp(nonce: string, isDev: boolean, mediaOrigin?: string, socketOrigin?: string) {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    `style-src 'self' ${isDev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    `img-src 'self' blob: data:${mediaOrigin ? ` ${mediaOrigin}` : ''}`,
    "font-src 'self'",
    // Narration audio (Gemini TTS) is fetched through the BFF and played from in-page blob: URLs.
    "media-src 'self' blob:",
    // Browser talks only to this origin (backend calls go through the server, BFF), plus the chat socket's backend.
    `connect-src 'self'${socketOrigin ? ` ${socketSources(socketOrigin)}` : ''}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const first = pathname.split('/')[1] ?? '';

  if (!isLocale(first)) {
    const locale = negotiateLocale(request.headers.get('accept-language'));
    return NextResponse.redirect(new URL(`/${locale}${pathname === '/' ? '' : pathname}${search}`, request.url));
  }

  // Fresh nonce per request; Next.js reads it from the request CSP header and applies it to its scripts.
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const csp = buildCsp(nonce, process.env.NODE_ENV === 'development', MEDIA_ORIGIN, SOCKET_ORIGIN);
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  return response;
}

export const config = {
  matcher: [
    {
      source: '/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
