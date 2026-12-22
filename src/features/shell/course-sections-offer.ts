'use client';

import { useSyncExternalStore } from 'react';

export interface CourseSectionChoice {
  id: string;
  title: string;
}

export interface CourseSectionsOffer {
  untitled: string;
  pickLabel: string;
  items: CourseSectionChoice[];
  open: (id: string) => void;
}

let offer: CourseSectionsOffer | null = null;
const listeners = new Set<() => void>();

export function setCourseSectionsOffer(next: CourseSectionsOffer | null) {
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
export function useCourseSectionsOffer() {
  return useSyncExternalStore(subscribe, () => offer, () => null);
}
