import { describe, expect, it } from 'vitest';
import { nextMsPerChar, nextWordStart, pickBestVoice, scoreVoice, speechChunks, spokenChars, type VoiceChoice } from './narration';

const v = (over: Partial<VoiceChoice> & Pick<VoiceChoice, 'uri' | 'name' | 'lang'>): VoiceChoice => ({
  localService: true,
  ...over,
});

describe('pickBestVoice', () => {
  it('prefers a neural Arabic voice over a compact English engine', () => {
    const compact = v({ uri: 'c', name: 'eSpeak compact', lang: 'en-US' });
    const neural = v({ uri: 'n', name: 'Microsoft Hoda Neural', lang: 'ar-EG', localService: false });
    const google = v({ uri: 'g', name: 'Google العربية', lang: 'ar-SA', localService: false });
    expect(pickBestVoice([compact, neural, google], 'ar')?.uri).toBe('n');
    expect(scoreVoice(compact, 'ar')).toBe(-1);
    expect(scoreVoice(google, 'ar')).toBeGreaterThan(scoreVoice(compact, 'en'));
  });

  it('honours an explicit choice when that voice is still installed', () => {
    const a = v({ uri: 'a', name: 'Google US English', lang: 'en-US', localService: false });
    const b = v({ uri: 'b', name: 'Samantha', lang: 'en-US' });
    expect(pickBestVoice([a, b], 'en', 'b')?.uri).toBe('b');
  });

  it('rejects Apple compact Maged (URI, not display name) in favour of Google or premium Majed', () => {
    const maged = v({ uri: 'com.apple.voice.compact.ar-SA.Maged', name: 'Maged', lang: 'ar-SA' });
    const majed = v({ uri: 'com.apple.voice.premium.ar-SA.Majed', name: 'Majed', lang: 'ar-SA' });
    const google = v({ uri: 'google-ar', name: 'Google العربية', lang: 'ar-SA', localService: false });
    expect(pickBestVoice([maged, google], 'ar')?.uri).toBe('google-ar');
    expect(pickBestVoice([maged, majed], 'ar')?.uri).toBe(majed.uri);
    expect(scoreVoice(maged, 'ar')).toBeGreaterThanOrEqual(0);
    expect(scoreVoice(google, 'ar')).toBeGreaterThan(scoreVoice(maged, 'ar'));
  });
});

describe('speechChunks', () => {
  it('splits on sentence punctuation and keeps original offsets', () => {
    const src = 'Hello there. How are you? Fine.';
    const chunks = speechChunks(src);
    expect(chunks.map((c) => c.text)).toEqual(['Hello there.', 'How are you?', 'Fine.']);
    expect(chunks.every((c) => src.slice(c.start, c.start + c.text.length) === c.text)).toBe(true);
    expect(speechChunks('مرحبا. كيف حالك؟').map((c) => c.text).join(' ')).toContain('مرحبا');
  });

  it('maps a later sentence after a blank line to the right character', () => {
    const src = 'Hello.\n\nWorld is here.';
    const world = speechChunks(src).find((c) => c.text.startsWith('World'));
    expect(world?.start).toBe(src.indexOf('World'));
  });

  it('keeps Arabic utterances short so compact engines stay intelligible', () => {
    const src = 'هذا درس طويل جدا عن الحركة والقوى وكيف تؤثر في الأجسام من حولنا في الحياة اليومية وفي المختبر أيضا عند دراسة القوانين الأساسية.';
    const chunks = speechChunks(src, 80);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((c) => c.text.length <= 80)).toBe(true);
    expect(chunks.every((c) => src.slice(c.start, c.start + c.text.length) === c.text)).toBe(true);
  });
});

describe('spokenChars', () => {
  it('advances with elapsed time from the start of speech', () => {
    expect(spokenChars(0, 100, 1000)).toBe(0);
    expect(spokenChars(500, 100, 1000)).toBe(50);
    expect(spokenChars(1000, 100, 1000)).toBe(100);
    expect(spokenChars(500, 100, 1000)).toBeLessThan(spokenChars(900, 100, 1000));
  });
});

describe('nextMsPerChar', () => {
  it('learns the real voice speed from a finished chunk and ignores implausible ones', () => {
    expect(nextMsPerChar(undefined, 7000, 100)).toBe(70); // first measurement is taken as is
    expect(nextMsPerChar(70, 9000, 100)).toBeCloseTo(70 * 0.4 + 90 * 0.6); // later ones are blended
    expect(nextMsPerChar(70, 100, 100)).toBe(70); // 1 ms/char: an engine glitch, ignored
    expect(nextMsPerChar(70, 500, 5)).toBe(70); // too short to measure
  });
});

describe('nextWordStart', () => {
  it('moves to the following word and stops at the end', () => {
    const t = 'ما الذي يجعل';
    expect(nextWordStart(t, 0, t.length)).toBe(3);
    expect(nextWordStart(t, 3, t.length)).toBe(8);
    expect(nextWordStart(t, 8, t.length)).toBe(t.length);
  });
});
