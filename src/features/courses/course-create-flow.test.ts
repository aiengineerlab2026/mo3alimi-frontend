import { describe, expect, it } from 'vitest';
import { applyCourseAnswer, EMPTY_COURSE, parseLanguage, type CourseDraft, type CourseStep } from './course-create-flow';

function run(answers: [CourseStep, string][], start: CourseDraft = EMPTY_COURSE) {
  let draft = start;
  let step: CourseStep = 'title';
  for (const [expected, text] of answers) {
    expect(step).toBe(expected);
    const r = applyCourseAnswer(step, text, draft);
    if (!r.ok) throw new Error(r.reason);
    ({ draft, step } = r);
  }
  return { draft, step };
}

describe('course creation conversation', () => {
  it('asks every question in order, skipping the optional ones on empty answers', () => {
    const { draft, step } = run([
      ['title', '  Signals  '],
      ['description', ''],
      ['grade', 'Year 1'],
      ['audience', 'Engineering faculty students'],
      ['levels', ''],
      ['language', 'English'],
      ['prerequisites', 'Calculus I'],
      ['priorKnowledge', ''],
      ['logo', ''],
      ['banner', ''],
    ]);
    expect(step).toBe('done');
    expect(draft).toMatchObject({ title: 'Signals', description: '', grade: 'Year 1', language: 'en', audience: { targetAudience: 'Engineering faculty students', prerequisites: 'Calculus I', priorKnowledge: '' } });
  });

  it('asks for a logo and a banner, then about recording the voice last, only when it is offered', () => {
    const d = { ...EMPTY_COURSE, language: 'ar' as const };
    expect(applyCourseAnswer('priorKnowledge', '', d, true)).toMatchObject({ ok: true, step: 'logo' });
    expect(applyCourseAnswer('logo', 'logo.png', d, true)).toMatchObject({ ok: true, step: 'banner' });
    expect(applyCourseAnswer('banner', '', d, true)).toMatchObject({ ok: true, step: 'voice' });
    expect(applyCourseAnswer('banner', 'cover.jpg', d, false)).toMatchObject({ ok: true, step: 'done' });
    expect(applyCourseAnswer('voice', '', d, true)).toMatchObject({ ok: true, step: 'done', draft: d });
  });

  it('requires a title and an audience, and a language when none was suggested', () => {
    expect(applyCourseAnswer('title', 'x', EMPTY_COURSE)).toEqual({ ok: false, reason: 'title' });
    expect(applyCourseAnswer('audience', 'ab', EMPTY_COURSE)).toEqual({ ok: false, reason: 'audience' });
    expect(applyCourseAnswer('language', '', EMPTY_COURSE)).toEqual({ ok: false, reason: 'language' });
    expect(applyCourseAnswer('language', 'French', EMPTY_COURSE)).toEqual({ ok: false, reason: 'language' });
    // An empty answer confirms the suggested language; a named one replaces it.
    expect(applyCourseAnswer('language', '', { ...EMPTY_COURSE, language: 'ar' })).toMatchObject({ ok: true, draft: { language: 'ar' } });
    expect(applyCourseAnswer('language', 'الإنجليزية', { ...EMPTY_COURSE, language: 'ar' })).toMatchObject({ ok: true, draft: { language: 'en' } });
  });

  it('reads language names in both languages', () => {
    expect(['Arabic', 'ar', 'العربية', 'عربي'].map(parseLanguage)).toEqual(['ar', 'ar', 'ar', 'ar']);
    expect(['english', 'EN', 'الإنجليزية', 'انجليزي'].map(parseLanguage)).toEqual(['en', 'en', 'en', 'en']);
    expect(parseLanguage('maybe')).toBeNull();
  });
});
