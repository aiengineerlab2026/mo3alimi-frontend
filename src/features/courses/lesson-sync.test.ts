import { describe, expect, it } from 'vitest';
import { materialFor, spokenScript, splitAtCues } from './lesson-sync';
import { learningSessionSchema } from './types';

const S = '00000000-0000-4000-8000-0000000000aa';
const visual = { documentId: '00000000-0000-4000-8000-000000000001', unit: 1, kind: 'png', caption: 'fig' };
const msg = (partIndex: number, highlights: unknown, id = '00000000-0000-4000-8000-0000000000b1') => ({ id, role: 'tutor', text: 'x', sectionId: S, partIndex, highlights, createdAt: '2026-01-01T00:00:00.000Z' });
const session = (messages: unknown[]) =>
  learningSessionSchema.parse({
    id: '00000000-0000-4000-8000-0000000000cc', kind: 'preview', status: 'active', scope: 'section', version: 1, courseTitle: 'C', language: 'en',
    section: { id: S, title: 'S', index: 0, count: 1 },
    part: { index: 1, total: 3, title: 'P2', type: 'explanation', question: null, options: null, visuals: [visual], diagramFocus: { diagramId: 'qa', nodes: ['q'], edges: [] } },
    syllabus: [], attempts: 0, maxAttempts: 3, diagrams: [], messages,
  });

describe('splitAtCues', () => {
  it('cuts the text where each cue starts and keeps every character', () => {
    const text = 'Intro. First the docs. Then the index.';
    const segs = splitAtCues(text, [{ at: text.indexOf('Then'), nodes: ['index'], edges: [] }, { at: text.indexOf('First'), nodes: ['docs'], edges: [] }]);
    expect(segs.map((s) => [s.start, s.text, s.highlight?.nodes ?? null])).toEqual([
      [0, 'Intro. ', null],
      [7, 'First the docs. ', ['docs']],
      [23, 'Then the index.', ['index']],
    ]);
  });

  it('applies a cue at 0 to the first segment and ignores out-of-range cues', () => {
    expect(splitAtCues('Hello', [{ at: 0, nodes: ['a'], edges: [] }, { at: 99, nodes: ['b'], edges: [] }])).toEqual([{ start: 0, text: 'Hello', highlight: { nodes: ['a'], edges: [] } }]);
  });
});

describe('spokenScript', () => {
  const opening = msg(1, null);
  const check = msg(1, null, '00000000-0000-4000-8000-0000000000b2');
  const reply = { ...msg(1, null, '00000000-0000-4000-8000-0000000000b3'), text: 'Try this analogy.' };

  it('speaks the vocalised narration for the opening tutor message of the current part', () => {
    const s = session([opening, check]);
    s.part!.narration = 'هَلْ لاحَظْتَ؟';
    expect(spokenScript(s.messages[0]!, s)).toBe('هَلْ لاحَظْتَ؟');
    expect(spokenScript(s.messages[1]!, s)).toBeNull();
  });

  it('does not replace a live tutor reply with the part opening', () => {
    const s = session([opening, check, reply]);
    s.part!.narration = 'هَلْ لاحَظْتَ؟';
    expect(spokenScript(s.messages[2]!, s)).toBeNull();
  });

  it('leaves speech on the shown text when there is no narration', () => {
    expect(spokenScript(session([opening]).messages[0]!, session([opening]))).toBeNull();
  });
});

describe('materialFor', () => {
  it("keeps feedback on the previous part on that part's diagram, without the next part's images", () => {
    const feedback = msg(0, { diagramId: 'rag', nodes: ['index'], edges: [], cues: [] });
    const s = session([feedback]);
    expect(materialFor(s.messages[0]!, s, true)).toEqual({ focus: { diagramId: 'rag', nodes: ['index'], edges: [], cues: [] }, visuals: [], highlight: { nodes: ['index'], edges: [] } });
  });

  it('leaves the panel alone for an unmapped message about an earlier part', () => {
    const s = session([msg(0, null)]);
    expect(materialFor(s.messages[0]!, s, true)).toBeNull();
  });

  it("uses the current part's diagram and visuals for its unmapped messages (e.g. the check question)", () => {
    const s = session([msg(1, null)]);
    expect(materialFor(s.messages[0]!, s, false)).toMatchObject({ focus: { diagramId: 'qa' }, visuals: [visual], highlight: { nodes: ['q'], edges: [] } });
  });

  it('starts with nothing lit when narration will light each cue in turn', () => {
    const s = session([msg(1, { diagramId: 'qa', nodes: ['q'], edges: [], cues: [{ at: 0, nodes: ['q'], edges: [] }] })]);
    expect(materialFor(s.messages[0]!, s, true)?.highlight).toEqual({ nodes: [], edges: [] });
    expect(materialFor(s.messages[0]!, s, false)?.highlight).toEqual({ nodes: ['q'], edges: [] });
  });
});
