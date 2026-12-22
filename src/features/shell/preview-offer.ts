'use client';

import { useSyncExternalStore } from 'react';

export interface PreviewOffer {
  id: string;
  label: string;
  open: () => void;
}

let offer: PreviewOffer | null = null;
const listeners = new Set<() => void>();

export function setPreviewOffer(next: PreviewOffer | null) {
  offer = next;
  listeners.forEach((fn) => fn());
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

/** Server snapshot is null, so hydration matches the server HTML even when a page published its offer first. */
export function usePreviewOffer() {
  return useSyncExternalStore(subscribe, () => offer, () => null);
}
