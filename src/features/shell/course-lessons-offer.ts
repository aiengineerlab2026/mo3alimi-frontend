'use client';

import { useSyncExternalStore } from 'react';

export interface CourseLessonChoice {
  id: string;
  title: string;
}

export interface CourseLessonsOffer {
  /** False for a teacher an organization assigned without editing rights: no Add/Edit lesson in the chat. */
  canEdit: boolean;
  untitled: string;
  pickLabel: string;
  items: CourseLessonChoice[];
  open: (id: string) => void;
}

let offer: CourseLessonsOffer | null = null;
const listeners = new Set<() => void>();

export function setCourseLessonsOffer(next: CourseLessonsOffer | null) {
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
export function useCourseLessonsOffer() {
  return useSyncExternalStore(subscribe, () => offer, () => null);
}
