import { describe, expect, it } from 'vitest';
import { partsFromDraft } from './preview-parts';
import { diagramNodeSchema, draftSchema, learningSessionSchema, refFileProblem, lessonSchema } from './types';

const file = (name: string, size: number) => ({ name, size }) as File;

describe('reference files', () => {
  it('accepts documents up to 20 MB and PNG/JPEG/WebP/GIF images up to 10 MB', () => {
    expect(refFileProblem(file('a.pdf', 19 * 1024 * 1024))).toBeNull();
    expect(refFileProblem(file('diagram.PNG', 2 * 1024 * 1024))).toBeNull();
    expect(refFileProblem(file('photo.jpg', 11 * 1024 * 1024))).toBe('tooLarge');
    expect(refFileProblem(file('a.svg', 10))).toBe('badType');
    expect(refFileProblem(file('steps.gif', 2 * 1024 * 1024))).toBeNull();
    expect(refFileProblem(file('big.gif', 11 * 1024 * 1024))).toBe('tooLarge');
  });

  it('reads references saved before the display flag existed as not shown', () => {
    const refs = lessonSchema.shape.references.parse([{ documentId: '00000000-0000-4000-8000-000000000000', fromUnit: 1, toUnit: 2 }]);
    expect(refs[0]?.showDuringExplanation).toBe(false);
  });
});

describe('part visuals', () => {
  it('reads parts and drafts saved before visuals existed as having none', async () => {
    const { partSchema, draftSchema } = await import('./types');
    expect(partSchema.shape.visuals.parse(undefined)).toEqual([]);
    expect(draftSchema.shape.unusedVisuals.parse(undefined)).toEqual([]);
  });

});

describe('tutor', () => {
  it('reads parts saved before the tutor redesign as adapting to nothing', async () => {
    const { partSchema } = await import('./types');
    expect(partSchema.shape.usesAnswers.parse(undefined)).toEqual([]);
  });

  it('reads lessons saved before diagrams as having none', async () => {
    const { partSchema, draftSchema, lessonDetailSchema } = await import('./types');
    expect(partSchema.shape.diagramFocus.parse(undefined)).toBeNull();
    expect(draftSchema.shape.diagrams.parse(undefined)).toEqual([]);
    expect(lessonDetailSchema.shape.diagrams.parse(undefined)).toEqual([]);
  });

  it('accepts adapt and feedback turns and strips anything else the server might add', async () => {
    const { tutorTurnSchema } = await import('./types');
    expect(tutorTurnSchema.parse({ task: 'adapt', content: 'c', narration: 'n' })).toEqual({ task: 'adapt', content: 'c', narration: 'n' });
    expect(tutorTurnSchema.parse({ task: 'feedback', verdict: 'skipped', feedback: 'f', narration: 'n', expectedAnswer: 'secret' })).toEqual({ task: 'feedback', verdict: 'skipped', feedback: 'f', narration: 'n' });
    expect(tutorTurnSchema.safeParse({ task: 'feedback', verdict: 'great', feedback: 'f', narration: 'n' }).success).toBe(false);
  });
});

describe('learning session', () => {
  it('keeps only student-safe fields of the current part', async () => {
    const { learningSessionSchema } = await import('./types');
    const id = '00000000-0000-4000-8000-000000000000';
    const v = learningSessionSchema.parse({
      id, kind: 'preview', status: 'active', scope: 'lesson', version: 2, courseTitle: 'Physics', language: 'en',
      lesson: { id, title: 'Inertia', index: 0, count: 1 },
      part: { index: 1, total: 3, title: 'Check', type: 'open_question', question: 'Why?', options: null, visuals: [], diagramFocus: null, expectedAnswer: 'secret', rubric: 'secret' },
      syllabus: [{ id, title: 'Inertia', parts: ['Intro', 'Check'], content: 'secret' }],
      attempts: 0, maxAttempts: 3, diagrams: [], messages: [],
    });
    expect(JSON.stringify(v)).not.toContain('secret');
    expect(v.syllabus[0]?.parts).toEqual(['Intro', 'Check']);
  });
});


describe('diagram node details and part videos', () => {
  it('keeps node details and defaults them for older diagrams', () => {
    expect(diagramNodeSchema.parse({ id: 'a', label: 'A', purpose: 'Why', example: 'Bus' })).toMatchObject({ purpose: 'Why', input: '', output: '', example: 'Bus' });
  });

  it('carries draft part keys into the preview parts (videos follow them)', () => {
    const part = { type: 'concept', title: 't', content: 'c', narration: 'n', question: null, options: null, correctOptionId: null, expectedAnswer: null, rubric: null, interactionRequired: false, hint: null, correctFeedback: null, incorrectFeedback: null, objectives: [], citations: [] };
    const draft = draftSchema.parse({ title: 'x', summary: '', objectives: [], durationMinutes: 5, contextWarning: null, parts: [{ ...part, key: 'k-1' }, part] });
    expect(partsFromDraft('00000000-0000-4000-8000-000000000001', draft).map((p) => p.partKey)).toEqual(['k-1', '']);
  });

  it('reads a session without video fields from an older backend', () => {
    const base = {
      id: '00000000-0000-4000-8000-000000000001', voice: 'gemini', kind: 'preview', status: 'active', scope: 'lesson', version: 1, courseTitle: 'c', language: 'en',
      lesson: { id: '00000000-0000-4000-8000-000000000002', title: 's', index: 0, count: 1 },
      part: { index: 0, total: 1, title: 'p', type: 'concept', question: null, options: null, visuals: [], diagramFocus: null },
      syllabus: [], attempts: 0, maxAttempts: 3, diagrams: [], messages: [],
    };
    const s = learningSessionSchema.parse(base);
    expect(s.videoStage).toBe(false);
    expect(s.part?.video).toBeNull();
    expect(s.part?.narration).toBe('');
  });
});
