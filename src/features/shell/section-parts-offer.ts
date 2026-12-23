'use client';

import { useSyncExternalStore } from 'react';
import type { Audience, AudienceOverride, DiagramFocus, PartVisual, SectionDiagram, TutorTurn } from '@/features/courses/types';
import type { Dictionary } from '@/i18n/get-dictionary';

export interface SectionSettings {
  title: string;
  audience: string;
  description: string;
  override: AudienceOverride;
  /** What the section inherits. */
  courseAudience: Audience;
}

export interface SectionPartView {
  key: string;
  typeLabel: string;
  title: string;
  content: string;
  question: string | null;
  spoken: string;
  /** Block colour: question (saffron), choice = multiple choice (violet), content (accent blue). */
  tone: 'question' | 'choice' | 'content';
  /** Teacher view only: options with the correct one marked. */
  options: { id: string; text: string }[] | null;
  correctOptionId: string | null;
  attachmentRequired: boolean;
  visuals: PartVisual[];
  diagramFocus: DiagramFocus | null;
  /** 1-based earlier questions whose answers this part adapts to. */
  usesAnswers: number[];
  /** Saved before the tutor redesign: still holds {{pN}}/{{answer}} slots, so it is always adapted before playing. */
  legacySlots: boolean;
}

/** One lesson turn sent to the tutor; answers are the learner's (untrusted on the server). */
export interface TutorRequest {
  task: 'adapt' | 'feedback';
  part: number;
  /** Feedback only; null = skipped. */
  answer?: string | null;
  history: { part: number; answer: string | null }[];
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
    pause: string;
    resume: string;
    audience: string;
    description: string;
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
    yourAnswer: string;
    companionTitle: string;
    unitNames: Record<PartVisual['kind'], string>; // "Page", "Slide", …
    answerPh: string;
    removeAnswer: string;
    requireAttachment: string;
    attachmentNote: string;
    attachFiles: string;
    fileTooBig: string; // "{name}"
    removeFile: string; // "{name}"
    arVoiceHint: string;
    unusedVisuals: string; // "{names}"
    voiceUnavailable: string;
    useDeviceVoice: string;
    checkAnswer: string;
    skipQuestion: string;
    adapting: string;
    tutorFailed: string;
    verdict: Record<Extract<TutorTurn, { task: 'feedback' }>['verdict'], string>;
  };
  lang: 'ar' | 'en';
  /** Server narration endpoint (neural voice, cached per course). */
  speechUrl?: string;
  /** Draft review: references marked "show" that no part uses. */
  unusedVisuals: string[];
  diagrams: SectionDiagram[];
  parts: SectionPartView[];
  settings: SectionSettings;
  /** Labels for the audience fields. */
  coursesT: Dictionary['courses'];
  suggestedAssessments: string[];
  save: (index: number, next: { title: string; content: string; question: string | null; attachmentRequired: boolean; diagramFocus: DiagramFocus | null }) => Promise<void>;
  remove: (index: number) => Promise<void>;
  saveSettings: (next: SectionSettings) => Promise<void>;
  generateAssessment: (instructions: string) => Promise<void>;
  /** Runtime tutor: adapts a part to earlier answers or gives feedback; spoken text is the shown Markdown. */
  tutor: (req: TutorRequest) => Promise<TutorTurn>;
  add?: () => Promise<void>;
  acceptDraft?: () => Promise<void>;
  regenerate?: () => Promise<void>;
  discardDraft?: () => Promise<void>;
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
