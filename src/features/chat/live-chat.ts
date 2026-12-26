'use client';

import { useCallback, useSyncExternalStore } from 'react';

/**
 * The assistant conversation outlives its panel: moving to a page with another layout, or past a builder chat,
 * remounts the panel, and it picks up the same conversation (a reply still streaming included). Per tab; cleared on
 * sign-out. ponytail: module state, not persisted; a full reload starts a fresh chat (history lists the old ones).
 */
type Live = { conversationId: string | null; messages: unknown[]; busy: boolean; abort: AbortController | null; titleVersion: number };
const initial: Live = { conversationId: null, messages: [], busy: false, abort: null, titleVersion: 0 };
let live: Live = { ...initial };
const subs = new Set<() => void>();
const subscribe = (f: () => void) => (subs.add(f), () => void subs.delete(f));
const emit = () => subs.forEach((f) => f());

export function useLive<K extends keyof Live, V extends Live[K] = Live[K]>(k: K) {
  const value = useSyncExternalStore(subscribe, () => live[k], () => initial[k]) as V;
  const set = useCallback(
    (x: V | ((prev: V) => V)) => {
      live = { ...live, [k]: typeof x === 'function' ? (x as (prev: V) => V)(live[k] as V) : x };
      emit();
    },
    [k],
  );
  return [value, set] as const;
}

/** The sidebar's chat list reloads when a conversation is created, renamed by the AI or deleted. */
export const chatsChanged = () => {
  live = { ...live, titleVersion: live.titleVersion + 1 };
  emit();
};

export function resetChat() {
  live.abort?.abort();
  live = { ...initial, titleVersion: live.titleVersion };
  emit();
}
