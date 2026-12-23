import { describe, expect, it } from 'vitest';
import { applyCreateAnswer, parseAskLimit, type CreateDraft } from './section-create-flow';

const empty: CreateDraft = { title: '', description: '', sourceMode: 'general', hasRefs: false, flow: '', story: '', askLimit: 20 };

describe('applyCreateAnswer', () => {
  it('asks for files after a name, skips mode when there are no files, then flow and story', () => {
    expect(applyCreateAnswer('name', 'N', empty)).toEqual({ ok: false, reason: 'name' });
    const named = applyCreateAnswer('name', 'Inertia', empty);
    expect(named.ok && named.step).toBe('refs');
    const noFiles = applyCreateAnswer('refs', 'skip', named.ok ? named.draft : empty);
    expect(noFiles.ok && noFiles.step).toBe('description');
    expect(applyCreateAnswer('description', 'too short', noFiles.ok ? noFiles.draft : empty).ok).toBe(false);
    const described = applyCreateAnswer('description', 'Explain inertia with everyday examples.', noFiles.ok ? noFiles.draft : empty);
    expect(described.ok && described.step).toBe('flow');
    const skippedFlow = applyCreateAnswer('flow', '', described.ok ? described.draft : empty);
    expect(skippedFlow.ok && skippedFlow.step).toBe('story');
    const story = applyCreateAnswer('story', 'A skateboard that keeps rolling.', skippedFlow.ok ? skippedFlow.draft : empty);
    expect(story.ok && story.step).toBe('asks');
    expect(story.ok && story.draft.story).toContain('skateboard');
    const done = applyCreateAnswer('asks', '', story.ok ? story.draft : empty);
    expect(done.ok && done.step).toBe('done');
    expect(done.ok && done.draft.askLimit).toBe(20);
  });

  it('lets the teacher skip the story', () => {
    const skipped = applyCreateAnswer('story', '  ', empty);
    expect(skipped.ok && skipped.step).toBe('asks');
    expect(skipped.ok && skipped.draft.story).toBe('');
  });

  it('defaults extra AI questions to 20 and rejects numbers outside 0–100', () => {
    expect(parseAskLimit('')).toBe(20);
    expect(parseAskLimit('20 questions')).toBe(20);
    expect(parseAskLimit('٠')).toBe(0);
    expect(parseAskLimit('101')).toBeNull();
    expect(parseAskLimit('-1')).toBeNull();
    expect(applyCreateAnswer('asks', '3', empty)).toEqual({ ok: true, step: 'done', draft: { ...empty, askLimit: 3 } });
    expect(applyCreateAnswer('asks', 'nope', empty).ok).toBe(false);
  });

  it('lets the AI name the section when the name is skipped', () => {
    const skipped = applyCreateAnswer('name', '  ', empty);
    expect(skipped.ok && skipped.step).toBe('refs');
    expect(skipped.ok && skipped.draft.title).toBe('');
  });

  it('asks restrict vs general knowledge after documents are attached', () => {
    const named = applyCreateAnswer('name', 'Inertia', { ...empty, hasRefs: true });
    const refs = applyCreateAnswer('refs', 'uploaded', named.ok ? { ...named.draft, hasRefs: true } : empty);
    expect(refs.ok && refs.step).toBe('mode');
    const mode = applyCreateAnswer('mode', 'Only these documents', refs.ok ? refs.draft : empty);
    expect(mode.ok && mode.draft.sourceMode).toBe('references_only');
    const skipped = applyCreateAnswer('description', '', mode.ok ? mode.draft : empty);
    expect(skipped.ok && skipped.step).toBe('flow');
  });

  it('accepts a reviewed flow with node descriptions and -> edges', () => {
    const described = applyCreateAnswer('description', 'Teach retrieval augmented generation.', empty);
    const draft = described.ok ? described.draft : empty;
    expect(applyCreateAnswer('flow', 'Query -> Index', draft).ok).toBe(false);
    const flow = applyCreateAnswer(
      'flow',
      `Query: the learner's question
Index: stored chunks
Query -> Index: retrieve`,
      draft,
    );
    expect(flow.ok && flow.step).toBe('story');
    expect(flow.ok && flow.draft.flow).toContain('Query -> Index');
  });
});
