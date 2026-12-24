'use client';

import { useSyncExternalStore, type ReactNode } from 'react';
import type { Audience, AudienceOverride, DiagramFocus, PartVisual, SectionDiagram } from '@/features/courses/types';
import type { Dictionary } from '@/i18n/get-dictionary';

export interface SectionSettings {
  title: string;
  audience: string;
  description: string;
  override: AudienceOverride;
  /** What the section inherits. */
  courseAudience: Audience;
  /** Extra AI questions a student may ask (not answers to “Is that clear?”). */
  askLimit: number;
  /** Narration voice override; null = the course's voice. */
  narrationVoice: string | null;
}

export interface SectionPartView {
  key: string;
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

export interface SectionPartsOffer {
  busy: boolean;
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
  };
  lang: 'ar' | 'en';
  /** The teacher has a cloned voice (labels the "My voice" option). */
  hasVoice: boolean;
  /** Shown in the chat header next to the section title. */
  courseTitle?: string;
  /** The draft's title while reviewing, else the saved one. */
  sectionTitle?: string;
  /** Draft review: references marked "show" that no part uses. */
  unusedVisuals: string[];
  diagrams: SectionDiagram[];
  parts: SectionPartView[];
  settings: SectionSettings;
  /** Labels for the audience fields. */
  coursesT: Dictionary['courses'];
  suggestedAssessments: string[];
  save: (index: number, next: { title: string; content: string; question: string | null; attachmentRequired: boolean; diagramFocus: DiagramFocus | null; material: 'diagram' | 'visual' | null }) => Promise<void>;
  remove: (index: number) => Promise<void>;
  saveSettings: (next: SectionSettings) => Promise<void>;
  generateAssessment: (instructions: string) => Promise<void>;
  /** Opens the student preview at this part (clean session, real tutor). */
  previewPart?: (index: number) => void;
  /** Shows the part in the material panel: its title for 2 s, then its image/page (generated when it has none). */
  showPart?: (index: number) => void;
  /** The part's video controls (rendered by the courses feature, so this panel stays generic). */
  renderVideo?: (index: number) => ReactNode;
  add?: () => Promise<void>;
  acceptDraft?: () => Promise<void>;
  regenerate?: () => Promise<void>;
  discardDraft?: () => Promise<void>;
}

/** Window event asking the teacher chat to open the student preview (whole section, or one part when `part` is set). */
export const STUDENT_PREVIEW_EVENT = 'm3:student-preview';
export interface StudentPreviewRequest {
  sectionId: string;
  source: 'draft' | 'saved';
  part?: number;
}

let offer: SectionPartsOffer | null = null;
const listeners = new Set<() => void>();

export function setSectionPartsOffer(next: SectionPartsOffer | null) {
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
export function useSectionPartsOffer() {
  return useSyncExternalStore(subscribe, () => offer, () => null);
}
