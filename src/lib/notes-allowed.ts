'use client';

import { createContext, useContext } from 'react';

/** Lesson notes are for learners: staff (creators, teachers, organizations, admins) don't get the Notes panel or clip buttons. */
export const NotesAllowedContext = createContext(true);
export const useNotesAllowed = () => useContext(NotesAllowedContext);
