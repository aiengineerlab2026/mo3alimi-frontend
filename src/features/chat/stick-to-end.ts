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
 * Keep the chat transcript pinned to the latest message when a new one is added,
 * and while the last message grows (streaming), unless the user scrolled up.
 */
export function useStickChatToEnd(itemCount: number) {
  const scroller = useRef<HTMLDivElement>(null);
  const pin = useRef(true);

  useEffect(() => {
    pin.current = true;
    const id = requestAnimationFrame(() => scrollChatToEnd(scroller.current));
    return () => cancelAnimationFrame(id);
  }, [itemCount]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onScroll = () => {
      pin.current = isNearChatEnd(el);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    const inner = el.firstElementChild;
    const ro = new ResizeObserver(() => {
      if (pin.current) scrollChatToEnd(el);
    });
    if (inner) ro.observe(inner);
    return () => {
      el.removeEventListener('scroll', onScroll);
      ro.disconnect();
    };
  }, []);

  return scroller;
}
