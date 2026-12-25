'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

/**
 * A new course's logo and banner are drawn in the background (~10 s). While `pending`, re-fetches the page every
 * few seconds so they appear without a reload; stops when nothing is pending or after a minute.
 */
export function RefreshWhileImagesPending({ pending }: { pending: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!pending) return;
    const started = Date.now();
    const timer = setInterval(() => {
      if (Date.now() - started > 60_000) clearInterval(timer);
      else router.refresh();
    }, 4000);
    return () => clearInterval(timer);
  }, [pending, router]);
  return null;
}
