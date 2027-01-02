'use client';

import { useSyncExternalStore } from 'react';
import { bff } from './client-api';
import { isSafeSvg, NOTE_SVG_MAX, visualNoteSvg } from './download-material';
import { lessonNotesSchema, type LessonNotes, type NoteItem } from './types';

export type NoteClip = Omit<NoteItem, 'id'>;

type Snapshot = { lessonId: string | null; notes: LessonNotes; status: 'idle' | 'loading' | 'ready' | 'error'; notice: string | null; open: boolean };
const empty: LessonNotes = { text: '', items: [] };
let snap: Snapshot = { lessonId: null, notes: empty, status: 'idle', notice: null, open: false };
const listeners = new Set<() => void>();
const emit = (next: Snapshot) => {
  snap = next;
  for (const l of listeners) l();
};

let saveToken = 0;
async function persist(notes: LessonNotes, notice: string | null = snap.notice) {
  const id = snap.lessonId;
  if (!id || snap.status === 'loading') {
    emit({ ...snap, notice });
    return;
  }
  const my = ++saveToken;
  emit({ ...snap, notes, status: 'ready', notice });
  try {
    const saved = await bff(`/lessons/${id}/notes`, lessonNotesSchema, { method: 'PUT', body: notes });
    if (my === saveToken) emit({ ...snap, notes: saved, status: 'ready' });
  } catch {
    if (my === saveToken) emit({ ...snap, status: 'error' });
  }
}

export async function loadLessonNotes(lessonId: string) {
  const my = ++saveToken;
  emit({ lessonId, notes: empty, status: 'loading', notice: null, open: false });
  try {
    const notes = await bff(`/lessons/${lessonId}/notes`, lessonNotesSchema);
    if (my === saveToken) emit({ lessonId, notes, status: 'ready', notice: null, open: false });
  } catch {
    if (my === saveToken) emit({ ...snap, status: 'error' });
  }
}

export function clearLessonNotes() {
  saveToken += 1;
  emit({ lessonId: null, notes: empty, status: 'idle', notice: null, open: false });
}

export function openLessonNotes() {
  if (!snap.open) emit({ ...snap, open: true });
}

export function closeLessonNotes() {
  if (snap.open) emit({ ...snap, open: false });
}

export type PartClipSource = {
  title: string;
  content?: string | null;
  question?: string | null;
  options?: { text: string }[] | null;
  hint?: string | null;
  objectives?: string[] | null;
};

/** Full part body as markdown, without answer keys. Title is stored separately. */
export function partClip(part: PartClipSource): NoteClip {
  const heading = part.title.trim() || 'Part';
  const blocks: string[] = [];
  if (part.content?.trim()) blocks.push(part.content.trim());
  if (part.question?.trim()) blocks.push(part.question.trim());
  if (part.options?.length) {
    const lines = part.options.map((o, i) => `${String.fromCharCode(65 + i)}. ${o.text.trim()}`).filter((line) => line.length > 3);
    if (lines.length) blocks.push(lines.join('\n'));
  }
  if (part.hint?.trim()) blocks.push(part.hint.trim());
  if (part.objectives?.length) {
    const lines = part.objectives.map((o) => `- ${o.trim()}`).filter((line) => line.length > 2);
    if (lines.length) blocks.push(lines.join('\n'));
  }
  return { kind: 'part', title: heading, text: blocks.join('\n\n') || heading };
}

function pushItem(clip: NoteClip, notes: LessonNotes, addedLabel?: string, text = notes.text) {
  if (!snap.lessonId || snap.status === 'loading') return;
  const title = clip.title.trim().slice(0, 200) || clip.kind;
  const body = (clip.text.trim() || title).slice(0, 20_000);
  const svg = clip.svg && isSafeSvg(clip.svg, NOTE_SVG_MAX) ? clip.svg : undefined;
  const notice = addedLabel ?? null;
  window.dispatchEvent(new Event('m3:show-workspace'));
  if (notes.items.some((i) => i.kind === clip.kind && i.title === title && (svg ? i.svg === svg : i.text === body))) {
    emit({ ...snap, notice, open: true });
    return;
  }
  const item: NoteItem = { id: crypto.randomUUID(), kind: clip.kind, title, text: body, ...(svg ? { svg } : {}) };
  const next = { text, items: [...notes.items, item].slice(-40) };
  emit({ ...snap, notes: next, open: true, notice });
  void persist(next, notice);
}

/** A part into the notes with its first picture (AI-drawn or uploaded); text only when there is none or it can't be read. */
export function clipPartNote(clip: NoteClip, visual: { documentId: string; unit: number } | undefined, addedLabel?: string) {
  if (!visual) return clipLessonNote(clip, addedLabel);
  void visualNoteSvg(visual).then(
    (svg) => clipLessonNote({ ...clip, svg }, addedLabel),
    () => clipLessonNote(clip, addedLabel),
  );
}

export function clipLessonNote(clip: NoteClip, addedLabel?: string) {
  pushItem(clip, snap.notes, addedLabel);
}

/** Typed composer: the text becomes a note item and the box is cleared. */
export function addTypedLessonNote(raw: string, addedLabel?: string) {
  const value = raw.trim().slice(0, 20_000);
  if (!value) return;
  const title = (value.split('\n')[0] ?? value).slice(0, 200);
  pushItem({ kind: 'note', title, text: value }, snap.notes, addedLabel, '');
}

export function setLessonNoteText(text: string) {
  void persist({ ...snap.notes, text: text.slice(0, 20_000) });
}

export function removeLessonNoteItem(id: string) {
  void persist({ ...snap.notes, items: snap.notes.items.filter((i) => i.id !== id) });
}

export function clearLessonNoteNotice() {
  if (snap.notice) emit({ ...snap, notice: null });
}

export function useLessonNotes() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => snap,
    () => snap,
  );
}
