import { type NextRequest } from 'next/server';
import { GUEST_COOKIE, GUEST_COOKIE_OPTIONS, validGuestId } from '@/lib/guest';
import { SESSION_COOKIE } from '@/lib/session';
import { serverEnv } from '@/lib/server-env';

/**
 * BFF proxy: the browser never talks to the backend directly and never sees the session token.
 * - Only allowlisted API areas (auth endpoints go through Server Actions, which set the cookie).
 * - State-changing requests must be same-origin (CSRF defence for cookie auth).
 * - The backend still authorizes every request.
 */
const ALLOWED = /^(public|conversations|admin|guest|courses|lessons|parts|jobs|documents|assessments|assessment-questions|prompts|learning-sessions|videos|voice|me|exercises|exercise-assignments|exams|exam-attempts|messages|organization)(\/|$)/;
const FILE_NAME = /^[A-Za-z0-9%._~()'!*-]{1,600}$/; // encodeURIComponent output only
const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{8,100}$/;
const GUEST = /^guest(\/|$)/;
// Signed-out reads (the visitors' catalog images): no session sent, GET only.
const PUBLIC = /^public\//;
const SAFE_SEGMENT = /^[A-Za-z0-9._-]+$/;
// A single byte range, as <video> sends it for seeking.
const RANGE = /^bytes=\d{0,15}-\d{0,15}$/;

async function handle(req: NextRequest, ctx: RouteContext<'/api/v1/[...path]'>) {
  const { path } = await ctx.params;
  if (!path.every((s) => SAFE_SEGMENT.test(s)) || !ALLOWED.test(path.join('/'))) {
    return Response.json({ error: { code: 'NOT_FOUND', message: 'Not found' } }, { status: 404 });
  }
  if (req.method !== 'GET') {
    const site = req.headers.get('sec-fetch-site');
    const origin = req.headers.get('origin');
    const sameOrigin = site ? site === 'same-origin' : origin === req.nextUrl.origin;
    if (!sameOrigin) return Response.json({ error: { code: 'FORBIDDEN', message: 'Cross-site request blocked' } }, { status: 403 });
  }
  const headers = new Headers({ accept: req.headers.get('accept') ?? 'application/json' });
  // Guest endpoints are anonymous: identified by a random HttpOnly cookie, rate-limited by the backend.
  let newGuestId: string | null = null;
  if (GUEST.test(path.join('/'))) {
    const guestId = validGuestId(req.cookies.get(GUEST_COOKIE)?.value) ?? (newGuestId = crypto.randomUUID());
    headers.set('x-guest-id', guestId);
    const fwd = req.headers.get('x-forwarded-for');
    if (fwd) headers.set('x-forwarded-for', fwd); // honoured only when the backend sets TRUST_PROXY
  } else if (PUBLIC.test(path.join('/'))) {
    if (req.method !== 'GET') return Response.json({ error: { code: 'NOT_FOUND', message: 'Not found' } }, { status: 404 });
  } else {
    const token = req.cookies.get(SESSION_COOKIE)?.value;
    if (!token) return Response.json({ error: { code: 'UNAUTHENTICATED', message: 'Authentication required' } }, { status: 401 });
    headers.set('authorization', `Bearer ${token}`);
  }

  const target = new URL(`/api/v1/${path.join('/')}${req.nextUrl.search}`, serverEnv.API_BASE_URL);
  const contentType = req.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);
  const idem = req.headers.get('idempotency-key');
  if (idem && IDEMPOTENCY_KEY.test(idem)) headers.set('idempotency-key', idem);
  const fileName = req.headers.get('x-file-name');
  if (fileName && FILE_NAME.test(fileName)) headers.set('x-file-name', fileName);
  const range = req.headers.get('range');
  if (range && RANGE.test(range)) headers.set('range', range);

  const upstream = await fetch(target, {
    method: req.method,
    headers,
    body: req.method === 'GET' || req.method === 'HEAD' ? null : await req.arrayBuffer(),
    signal: req.signal,
    cache: 'no-store',
  });
  const out = new Headers({ 'cache-control': 'private, no-store' });
  const ct = upstream.headers.get('content-type');
  if (ct) out.set('content-type', ct);
  // Media streaming (videos): pass the range answer through so seeking works; plus the backend's lock-down headers.
  // content-length only for media: fetch decompresses other bodies, so their upstream length would be wrong.
  const media = upstream.headers.has('accept-ranges');
  for (const h of ['content-range', 'accept-ranges', ...(media ? ['content-length'] : []), 'x-content-type-options', 'content-security-policy']) {
    const v = upstream.headers.get(h);
    if (v) out.set(h, v);
  }
  const res = new Response(upstream.body, { status: upstream.status, headers: out });
  if (newGuestId) {
    const o = GUEST_COOKIE_OPTIONS;
    res.headers.append('set-cookie', `${GUEST_COOKIE}=${newGuestId}; Path=${o.path}; Max-Age=${o.maxAge}; HttpOnly; SameSite=Lax${o.secure ? '; Secure' : ''}`);
  }
  return res;
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
