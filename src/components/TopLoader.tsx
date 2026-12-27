'use client';

import { useEffect, useRef } from 'react';

/** Link prefetches are background work, not something the user waits for. */
function isPrefetch(input: RequestInfo | URL, init?: RequestInit) {
  const h = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  return h.has('next-router-prefetch');
}

function sameOrigin(input: RequestInfo | URL) {
  const url = input instanceof Request ? input.url : String(input);
  return new URL(url, location.href).origin === location.origin;
}

/**
 * A page-wide progress bar at the top while any same-origin request is in flight: route changes (App Router loads
 * pages with fetch) and the BFF API calls. Shown only after 150 ms so quick requests don't flicker.
 * The look lives in globals.css (.m3-toploader); only data-state changes here, so the nonce CSP needs no inline style.
 * ponytail: wraps window.fetch once; requests made with XMLHttpRequest are not tracked (none in the app).
 */
export function TopLoader() {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    let active = 0;
    let show: ReturnType<typeof setTimeout> | undefined;
    let hide: ReturnType<typeof setTimeout> | undefined;
    const start = () => {
      if (active++ > 0) return;
      clearTimeout(hide);
      show = setTimeout(() => {
        el.dataset.state = 'idle';
        void el.offsetWidth; // restart the grow animation
        el.dataset.state = 'loading';
      }, 150);
    };
    const end = () => {
      if (--active > 0) return;
      clearTimeout(show);
      if (el.dataset.state !== 'loading') return;
      el.dataset.state = 'done';
      hide = setTimeout(() => (el.dataset.state = 'idle'), 500);
    };
    const original = window.fetch;
    window.fetch = (input, init) => {
      if (!sameOrigin(input) || isPrefetch(input, init)) return original(input, init);
      start();
      // Resolves at the response headers, so a streamed reply (chat) does not hold the bar.
      return original(input, init).finally(end);
    };
    return () => {
      window.fetch = original;
      clearTimeout(show);
      clearTimeout(hide);
    };
  }, []);
  return <div ref={bar} className="m3-toploader" data-state="idle" aria-hidden="true" />;
}
