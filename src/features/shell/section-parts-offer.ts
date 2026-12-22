'use client';

import { useSyncExternalStore } from 'react';
import type { Audience, AudienceOverride, PartVisual } from '@/features/courses/types';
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
  };
  lang: 'ar' | 'en';
  /** Server narration endpoint (neural voice, cached per course). */
  speechUrl?: string;
  /** Draft review: references marked "show" that no part uses. */
  unusedVisuals: string[];
  parts: SectionPartView[];
  settings: SectionSettings;
  /** Labels for the audience fields. */
  coursesT: Dictionary['courses'];
  suggestedAssessments: string[];
  save: (index: number, next: { title: string; content: string; question: string | null; attachmentRequired: boolean }) => Promise<void>;
  remove: (index: number) => Promise<void>;
  saveSettings: (next: SectionSettings) => Promise<void>;
  generateAssessment: (instructions: string) => Promise<void>;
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
