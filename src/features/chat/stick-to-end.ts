'use client';

import { useEffect, useRef } from 'react';

/** How close to the bottom counts as "following" the latest message. */
const SLACK = 96;

export function isNearChatEnd(el: Pick<HTMLElement, 'scrollHeight' | 'scrollTop' | 'clientHeight'>, slack = SLACK) {
  return el.scrollHeight - el.scrollTop - el.clientHeight <= slack;
}

export function scrollChatToEnd(el: { scrollHeight: number; scrollTop: number } | null) {
  if (!el) return;
  el.scrollTop = el.scrollHeight;
}

/**
 * Jumps to the latest message whenever a new one is added (always, even if the user had scrolled up), and keeps it in
 * view while it grows (streaming, charts, answer controls) unless the user scrolls up meanwhile.
 * `lastKey` must change with every new item: pass the last visible item's id (plus any transient rows), not a count,
 * since rows that appear and disappear together can leave a count unchanged.
 */
export function useStickChatToEnd(lastKey: string | number) {
  const scroller = useRef<HTMLDivElement>(null);
  const pin = useRef(true);

  useEffect(() => {
    pin.current = true;
    const id = requestAnimationFrame(() => scrollChatToEnd(scroller.current));
    return () => cancelAnimationFrame(id);
  }, [lastKey]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onScroll = () => {
      pin.current = isNearChatEnd(el);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  // Re-attached on every new item: the transcript's children change (an empty state gives way to the message list),
  // and a growing reply, chart or answer control must keep the end in view while pinned.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      if (pin.current) scrollChatToEnd(el);
    });
    for (const child of Array.from(el.children)) ro.observe(child);
    return () => ro.disconnect();
  }, [lastKey]);

  return scroller;
}
