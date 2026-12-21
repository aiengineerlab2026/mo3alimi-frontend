import 'server-only';

// Anonymous guest id: an opaque random key for the backend's free-question counter. Not a credential, no PII.
export const GUEST_COOKIE = process.env.NODE_ENV === 'production' ? '__Host-m3g' : 'm3g';
export const GUEST_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
  maxAge: 60 * 60 * 24 * 365,
} as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const validGuestId = (v: string | undefined) => (v && UUID.test(v) ? v : null);
