import type { NextConfig } from 'next';

// CSP is set per request in src/proxy.ts (nonce). These are the static headers.
const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=(), browsing-topics=()' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
];

const nextConfig: NextConfig = {
  // cacheComponents/partialPrefetching are off: Next.js documents them as incompatible with nonce-based CSP.
  poweredByHeader: false,
  // Fully prefetched links (only the lesson Parts | Exam tabs use prefetch={true}) are reused for 30 s, so switching
  // tabs needs no new request. Edits change those links' keys (see LessonTabLink); the default 5 min was too stale.
  experimental: { staleTimes: { static: 30 } },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
