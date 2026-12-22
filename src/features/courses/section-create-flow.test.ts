import { describe, expect, it } from 'vitest';
import { applyCreateAnswer, type CreateDraft } from './section-create-flow';

const empty: CreateDraft = { title: '', description: '', sourceMode: 'general', hasRefs: false };

describe('applyCreateAnswer', () => {
  it('asks for files after a name, skips mode when there are no files, then finishes', () => {
    expect(applyCreateAnswer('name', 'N', empty)).toEqual({ ok: false, reason: 'name' });
    const named = applyCreateAnswer('name', 'Inertia', empty);
    expect(named.ok && named.step).toBe('refs');
    const noFiles = applyCreateAnswer('refs', 'skip', named.ok ? named.draft : empty);
    expect(noFiles.ok && noFiles.step).toBe('description');
    expect(applyCreateAnswer('description', 'too short', noFiles.ok ? noFiles.draft : empty).ok).toBe(false);
    const done = applyCreateAnswer('description', 'Explain inertia with everyday examples.', noFiles.ok ? noFiles.draft : empty);
    expect(done.ok && done.step).toBe('done');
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
    expect(skipped.ok && skipped.step).toBe('done');
  });
});
