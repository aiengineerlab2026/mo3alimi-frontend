'use client';

import { useSyncExternalStore } from 'react';
import type { PartVisual } from './types';

/** What the material panel shows while a part is being narrated (null = nothing playing). */
let current: readonly PartVisual[] | null = null;
const listeners = new Set<() => void>();

export function setCompanion(next: readonly PartVisual[] | null) {
  const value = next?.length ? next : null;
  if (value === current) return;
  current = value;
  for (const l of listeners) l();
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

export const useCompanion = () => useSyncExternalStore(subscribe, () => current, () => null);
