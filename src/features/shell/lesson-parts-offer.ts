'use client';

import { useSyncExternalStore, type ReactNode } from 'react';
import type { Audience, AudienceOverride, DiagramFocus, PartVisual, LessonDiagram } from '@/features/courses/types';
import type { Dictionary } from '@/i18n/get-dictionary';

export interface LessonSettings {
  title: string;
  audience: string;
  description: string;
  override: AudienceOverride;
  /** What the lesson inherits. */
  courseAudience: Audience;
  /** Extra AI questions a student may ask (not answers to “Is that clear?”). */
  askLimit: number;
  /** Narration voice override; null = the course's voice. */
  narrationVoice: string | null;
  /** Optional deadline for learners (ISO); null = none. */
  dueAt: string | null;
}

export interface LessonPartView {
  key: string;
  type: string;
  typeLabel: string;
  title: string;
  content: string;
  question: string | null;
  /** Block colour: question (saffron), choice = multiple choice (violet), content (accent blue). */
  tone: 'question' | 'choice' | 'content';
  /** Teacher view only: options with the correct one marked. */
  options: { id: string; text: string }[] | null;
  correctOptionId: string | null;
  attachmentRequired: boolean;
  visuals: PartVisual[];
  diagramFocus: DiagramFocus | null;
  material: 'diagram' | 'visual' | null;
}

export interface LessonPartsOffer {
  busy: boolean;
  /** Shown centred over the parts while AI rewrites one part or the whole lesson. */
  regenerating?: string;
  labels: {
    edit: string;
    delete: string;
    title: string;
    content: string;
    question: string;
    preview: string;
    audience: string;
    description: string;
    askLimit: string;
    askLimitHint: string;
    dueAt: string;
    dueAtHint: string;
    instructions: string;
    instructionsPh: string;
    generate: string;
    suggestions: string;
    editSettings: string;
    addAssessment: string;
    addPart: string;
    partOf: string; // "Part {n} of {total}"
    correct: string;
    draftIntro: string; // "{n}" = number of draft parts
    companionTitle: string;
    unitNames: Record<PartVisual['kind'], string>; // "Page", "Slide", …
    requireAttachment: string;
    attachmentNote: string;
    unusedVisuals: string; // "{names}"
    selectAll: string;
    selectPart: string; // "{n}"
    deleteSelected: string; // "{n}"
    deleteSelectedConfirm: string; // "{n}"
    keepOnePart: string;
  };
  lang: 'ar' | 'en';
  /** The teacher has a cloned voice (labels the "My voice" option). */
  hasVoice: boolean;
  /** Shown in the chat header next to the lesson title. */
  courseTitle?: string;
  /** The draft's title while reviewing, else the saved one. */
  lessonTitle?: string;
  /** Draft review: references marked "show" that no part uses. */
  unusedVisuals: string[];
  diagrams: LessonDiagram[];
  parts: LessonPartView[];
  /** Exams linked to this lesson, shown after its parts. */
  settings: LessonSettings;
  /** Labels for the audience fields. */
  coursesT: Dictionary['courses'];
  suggestedAssessments: string[];
  save: (index: number, next: { type: string; title: string; content: string; question: string | null; attachmentRequired: boolean; diagramFocus: DiagramFocus | null; material: 'diagram' | 'visual' | null }) => Promise<void>;
  /** Removes these parts (by index); asks for confirmation itself. */
  remove: (indexes: number[]) => Promise<void>;
  saveSettings: (next: LessonSettings) => Promise<void>;
  generateAssessment: (instructions: string) => Promise<void>;
  /** Opens the student preview at this part (clean session, real tutor). */
  previewPart?: (index?: number) => void;
  /** Shows the part in the material panel: its title for 2 s, then its image/page (generated when it has none). */
  showPart?: (index: number) => void;
  /** The part's video controls (rendered by the courses feature, so this panel stays generic). */
  renderVideo?: (index: number) => ReactNode;
  /** The lesson material (diagram / reference page) as the current part shows it. */
  renderMaterial?: () => ReactNode;
  add?: () => Promise<void>;
  /** The AI writes a new part from the teacher's description (saved lessons only); the parts panel then opens it. */
  writePart?: (input: { description: string; type: string; after: number | null; visual: { documentId: string; unit: number } | null; attachmentRequired: boolean; video: File | null }) => Promise<void>;
  /** Reads a typed request (the last message) and acts on it; false = not about the lesson, the general chat answers. `say` shows the reply. */
  assist?: (messages: { role: 'user' | 'assistant'; content: string }[], say: (text: string) => void) => Promise<boolean>;
  /** The lesson's reference documents a part can show, with their page range. */
  materials: { documentId: string; fileName: string; from: number; to: number }[];
  /** Rewrites one part with AI (draft or saved). */
  regeneratePart?: (index: number) => Promise<void>;
  /** Shows another of the part's ranked visuals instead; the AI rewrites the part around it. */
  chooseVisual?: (index: number, visual: { documentId: string; unit: number }) => Promise<void>;
  acceptDraft?: () => Promise<void>;
  regenerate?: () => Promise<void>;
  discardDraft?: () => Promise<void>;
}

/** Window event asking the parts panel to open the part at this index (e.g. one just added). */
export const SELECT_PART_EVENT = 'm3:select-part';
/** The part open in the parts list (-1 = none), read when the teacher asks the AI to change "this part". */
export const openPart = { index: -1 }; // ponytail: module state, there is one lesson editor per page
export const selectPart = (index: number) => window.dispatchEvent(new CustomEvent<number>(SELECT_PART_EVENT, { detail: index }));

/** Window event asking the teacher chat to open the student preview (whole lesson, or one part when `part` is set). */
export const STUDENT_PREVIEW_EVENT = 'm3:student-preview';
export interface StudentPreviewRequest {
  lessonId: string;
  source: 'draft' | 'saved';
  part?: number;
}

let offer: LessonPartsOffer | null = null;
const listeners = new Set<() => void>();

export function setLessonPartsOffer(next: LessonPartsOffer | null) {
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
export function useLessonPartsOffer() {
  return useSyncExternalStore(subscribe, () => offer, () => null);
}
