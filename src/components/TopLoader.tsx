'use client';

import { useEffect, useRef } from 'react';

/**
 * A page load: the App Router fetches the next page's RSC payload. Skips prefetches (background work) and refreshes
 * (same URL as the page you're on, e.g. router.refresh after a save); API and Server Action calls carry no RSC header.
 */
function isNavigation(input: RequestInfo | URL, init?: RequestInit) {
  const h = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  if (!h.has('rsc') || h.has('next-router-prefetch')) return false;
  const url = new URL(input instanceof Request ? input.url : String(input), location.href);
  url.searchParams.delete('_rsc');
  return url.origin === location.origin && url.pathname + url.search !== location.pathname + location.search;
}

/**
 * A page-wide progress bar at the top while a new page loads (navigation only). Shown only after 150 ms so quick
 * loads don't flicker.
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
      if (!isNavigation(input, init)) return original(input, init);
      start();
      // Resolves at the response headers: the bar covers the wait for the server, not the streamed render.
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
