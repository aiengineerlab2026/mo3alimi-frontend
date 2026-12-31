'use client';

import { createContext, useContext, useEffect, useSyncExternalStore } from 'react';

/** Lesson notes are for learners: staff (creators, teachers, organizations, admins) don't get the Notes panel or clip buttons. */
export const NotesAllowedContext = createContext(true);

// Staff previewing a lesson see it as a learner would, notes included (the backend allows staff their own notes).
let previews = 0;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
/** Mounted by a learning session: notes are on while it is open, whoever is signed in. */
export function useLearnerView() {
  useEffect(() => {
    previews += 1;
    listeners.forEach((fn) => fn());
    return () => {
      previews -= 1;
      listeners.forEach((fn) => fn());
    };
  }, []);
}

export const useNotesAllowed = () => {
  const previewing = useSyncExternalStore(subscribe, () => previews > 0, () => false);
  return useContext(NotesAllowedContext) || previewing;
};
