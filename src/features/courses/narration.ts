'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

/** Provider-independent narration. The browser engine is the first implementation; a server TTS can implement the same interface. */
export interface Narrator {
  readonly supported: boolean;
  /** Resolves when speech ends ('ended') or is interrupted ('cancelled'). Only one utterance plays at a time. */
  /** `onWord` receives the character offset of each spoken word when the engine reports it (not all voices do). */
  speak(text: string, opts: { lang: 'ar' | 'en'; voiceURI?: string; rate: number; onWord?: (charIndex: number) => void }): Promise<'ended' | 'cancelled'>;
  stop(): void;
  pause(): void;
  resume(): void;
}

export interface VoiceChoice {
  uri: string;
  name: string;
  lang: string;
  localService: boolean;
}

/** Prefer neural / Google / premium voices; inspect URI as well as display name (Apple compact Arabic is named "Maged"). */
export function scoreVoice(v: VoiceChoice, lang: 'ar' | 'en'): number {
  const code = v.lang.toLowerCase().replace('_', '-');
  const blob = `${v.name} ${v.uri}`.toLowerCase();
  if (lang === 'ar' ? !code.startsWith('ar') : !code.startsWith('en')) return -1;
  let score = 50;
  if (lang === 'ar' && /^(ar-eg|ar-sa|ar-ae|ar-001|ar-xa)/.test(code)) score += 12;
  if (lang === 'ar' && code.startsWith('ar-eg')) score += 6;
  if (lang === 'en' && /^(en-us|en-gb|en-001)/.test(code)) score += 8;
  if (/\.premium\.|\.enhanced\.|\.eloquence\.|premium|enhanced|neural|natural|wavenet|studio|online/.test(blob)) score += 40;
  if (blob.includes('google')) score += 28;
  if (blob.includes('microsoft') && /online|neural|natural/.test(blob)) score += 22;
  if (!v.localService) score += 10;
  if (lang === 'ar' && /\b(majed|hoda|zariyah|salma|nora|noura|hazem)\b/.test(blob)) score += 30;
  if (/\.compact\.|compact|espeak|dummy|robot/.test(blob)) score -= 35;
  if (lang === 'ar' && /\b(maged|tarik|laila)\b/.test(blob) && !/premium|enhanced|neural/.test(blob)) score -= 20;
  return score;
}

export function pickBestVoice(voices: VoiceChoice[], lang: 'ar' | 'en', preferredURI?: string): VoiceChoice | undefined {
  if (preferredURI) {
    const chosen = voices.find((v) => v.uri === preferredURI);
    if (chosen) return chosen;
  }
  return voices
    .map((v) => ({ v, score: scoreVoice(v, lang) }))
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score)[0]?.v;
}

export interface SpeechChunk {
  text: string;
  start: number;
}

/** Engine lag after `onstart` before audible speech. Zero so the highlight can keep up with the voice. */
const AUDIO_LEAD_MS = 0;

/** Character offset in a chunk after `elapsedMs`. `durationMs` is the estimated utterance length. */
export function spokenChars(elapsedMs: number, length: number, durationMs: number): number {
  if (length <= 0) return 0;
  const t = elapsedMs - AUDIO_LEAD_MS;
  if (t <= 0) return 0;
  const expected = Math.max(1, durationMs);
  return Math.max(0, Math.min(length, Math.floor((t / expected) * length)));
}

/** Typical speaking speed at rate 1 (chars/s), used until the voice's real speed has been measured. */
const DEFAULT_CPS = { en: 14, ar: 10 } as const;
const CHUNK_MAX = { en: 240, ar: 140 } as const;

/**
 * Learned ms per character for a voice: blends the speed measured on a finished chunk into the previous estimate,
 * so the highlight follows the real voice from the second sentence on. Ignores implausible measurements.
 */
export function nextMsPerChar(prev: number | undefined, elapsedMs: number, chars: number): number | undefined {
  if (chars < 12 || elapsedMs <= 0) return prev;
  const measured = elapsedMs / chars;
  if (measured < 20 || measured > 400) return prev;
  return prev === undefined ? measured : prev * 0.4 + measured * 0.6;
}

/** Start of the word after the one at `from` (bounded by `end`), for voices that repeat a word event. */
export function nextWordStart(text: string, from: number, end: number): number {
  let i = from;
  while (i < end && !/\s/.test(text[i] ?? '')) i += 1;
  while (i < end && /\s/.test(text[i] ?? '')) i += 1;
  return Math.min(i, end);
}

/** Short utterances stay intelligible; `start` is the offset in the original string so word events stay aligned. */
export function speechChunks(text: string, max = 240): SpeechChunk[] {
  const out: SpeechChunk[] = [];
  const pushRange = (from: number, to: number) => {
    let i = from;
    while (to - i > max) {
      let cut = text.lastIndexOf(' ', i + max);
      if (cut <= i + 40) cut = i + max;
      out.push({ text: text.slice(i, cut), start: i });
      i = cut;
      while (i < to && /\s/.test(text[i] ?? '')) i += 1;
    }
    if (i < to && text.slice(i, to).trim()) out.push({ text: text.slice(i, to), start: i });
  };
  if (!text.trim()) return out;
  const re = /(?<=[.!?؟。;:…،\n])\s+/g;
  let from = 0;
  for (const m of text.matchAll(re)) {
    const at = m.index ?? 0;
    if (at > from) pushRange(from, at);
    from = at + m[0].length;
  }
  if (from < text.length) pushRange(from, text.length);
  if (!out.length) {
    const start = text.search(/\S/);
    if (start >= 0) out.push({ text: text.slice(start), start });
  }
  return out;
}

function asChoice(v: SpeechSynthesisVoice): VoiceChoice {
  return { uri: v.voiceURI, name: v.name, lang: v.lang, localService: v.localService };
}

export function browserNarrator(): Narrator {
  const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
  let settle: ((r: 'ended' | 'cancelled') => void) | null = null;
  let generation = 0;
  let hold = 0;
  let holdFrom = 0;
  const cancelPending = () => {
    generation += 1;
    const s = settle;
    settle = null;
    s?.('cancelled');
  };
  const held = () => hold + (holdFrom ? performance.now() - holdFrom : 0);
  // Measured speed per voice + rate, kept for this narrator's lifetime.
  const learned = new Map<string, number>();
  return {
    supported: !!synth,
    speak(text, { lang, voiceURI, rate, onWord }) {
      if (!synth || !text.trim()) return Promise.resolve('ended');
      cancelPending();
      const my = generation;
      const wasBusy = synth.speaking || synth.pending;
      synth.cancel();
      hold = 0;
      holdFrom = 0;
      const chunks = speechChunks(text, CHUNK_MAX[lang]);
      // Compact Arabic engines slur above ~0.9; keep English at the requested rate.
      const clampedRate = lang === 'ar' ? Math.min(0.92, Math.max(0.65, rate * 0.88)) : Math.min(1.15, Math.max(0.7, rate));
      const speedKey = `${lang}|${voiceURI ?? ''}|${clampedRate}`;
      return new Promise((resolve) => {
        settle = resolve;
        let i = 0;
        const finish = (r: 'ended' | 'cancelled') => {
          if (settle !== resolve) return;
          settle = null;
          resolve(r);
        };
        const next = () => {
          if (generation !== my || settle !== resolve) return finish('cancelled');
          const chunk = chunks[i];
          if (!chunk) return finish('ended');
          const u = new SpeechSynthesisUtterance(chunk.text);
          u.rate = clampedRate;
          u.pitch = lang === 'ar' ? 1.05 : 1;
          u.volume = 1;
          const voice = pickBestVoice(synth.getVoices().map(asChoice), lang, voiceURI);
          const native = voice && synth.getVoices().find((v) => v.voiceURI === voice.uri);
          if (native) {
            u.voice = native;
            u.lang = native.lang;
          } else {
            // Broad `ar` lets the engine pick a clearer Google/Microsoft voice instead of locking onto compact Maged via ar-SA.
            u.lang = lang === 'ar' ? 'ar' : 'en-US';
          }
          const base = chunk.start;
          const spokenLen = Math.max(1, chunk.text.replace(/\s+/g, ' ').length);
          const msPerChar = learned.get(speedKey) ?? 1000 / (DEFAULT_CPS[lang] * clampedRate);
          const durationMs = spokenLen * msPerChar;
          let lastBoundary = base;
          // Real word events from the engine are authoritative; the timer only fills in for voices that send none.
          let hasBoundaries = false;
          let rawLast: number | null = null;
          let started = 0;
          let heldAtStart = 0;
          let raf = 0;
          const emit = (n: number) => {
            const at = Math.max(lastBoundary, n);
            onWord?.(at);
          };
          const tick = () => {
            if (generation !== my || settle !== resolve || !started || !onWord || hasBoundaries) return;
            const elapsed = performance.now() - started - (held() - heldAtStart);
            // Never run past the chunk before the voice does: onend completes it.
            const cap = Math.floor(chunk.text.length * 0.97);
            emit(base + Math.min(cap, spokenChars(elapsed, chunk.text.length, durationMs)));
            raf = requestAnimationFrame(tick);
          };
          if (onWord) {
            u.onboundary = (e) => {
              if (settle !== resolve) return;
              if (e.name && e.name !== 'word') return;
              const ci = Math.max(0, Math.min(chunk.text.length, e.charIndex));
              hasBoundaries = true;
              cancelAnimationFrame(raf);
              // The word's start is enough to highlight it. charLength is unreliable (Arabic voices report whole
              // phrases), and adding it moved the highlight ahead of the voice. Never move backwards.
              // Some voices repeat the previous index for the following words: treat a repeat as the next word.
              const repeat = rawLast !== null && ci <= rawLast;
              rawLast = ci;
              lastBoundary = repeat ? nextWordStart(text, lastBoundary, base + chunk.text.length) : Math.max(lastBoundary, base + ci);
              onWord(lastBoundary);
            };
          }
          u.onstart = () => {
            started = performance.now();
            heldAtStart = held();
            if (onWord) raf = requestAnimationFrame(tick);
          };
          u.onend = () => {
            cancelAnimationFrame(raf);
            if (generation !== my || settle !== resolve) return;
            if (started) {
              const speed = nextMsPerChar(learned.get(speedKey), performance.now() - started - (held() - heldAtStart), spokenLen);
              if (speed !== undefined) learned.set(speedKey, speed);
            }
            onWord?.(base + chunk.text.length);
            i += 1;
            next();
          };
          u.onerror = () => {
            cancelAnimationFrame(raf);
            finish('cancelled');
          };
          synth.speak(u);
        };
        // Chrome drops the first syllables if speak() runs in the same turn as cancel(); iOS needs the first speak in the click.
        if (wasBusy) window.setTimeout(next, 60);
        else next();
      });
    },
    stop() {
      hold = 0;
      holdFrom = 0;
      cancelPending();
      synth?.cancel();
    },
    pause() {
      if (!holdFrom) holdFrom = performance.now();
      synth?.pause();
    },
    resume() {
      if (holdFrom) {
        hold += performance.now() - holdFrom;
        holdFrom = 0;
      }
      synth?.resume();
    },
  };
}

/** Voices for a language (loaded asynchronously by most browsers), best quality first. */
export function useVoices(lang: 'ar' | 'en') {
  const [voices, setVoices] = useState<{ uri: string; name: string }[]>([]);
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const load = () => {
      const ranked = window.speechSynthesis
        .getVoices()
        .map(asChoice)
        .map((v) => ({ v, score: scoreVoice(v, lang) }))
        .filter((x) => x.score >= 0)
        .sort((a, b) => b.score - a.score)
        .map((x) => ({ uri: x.v.uri, name: x.v.name }));
      setVoices(ranked);
    };
    load();
    window.speechSynthesis.addEventListener('voiceschanged', load);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', load);
    };
  }, [lang]);
  return voices;
}

/** One narrator per player; speech is cancelled when the player unmounts or the page is hidden. */
/** Good Arabic voices score well above this (Majed premium ≈ 130); Apple's compact Maged ≈ 7. */
const BASIC_VOICE_SCORE = 60;

const subscribeVoices = (cb: () => void) => {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return () => {};
  window.speechSynthesis.addEventListener('voiceschanged', cb);
  return () => window.speechSynthesis.removeEventListener('voiceschanged', cb);
};

/** True when the best Arabic voice on this device is a basic one that misreads unvocalised words. */
export function useBasicArabicVoice(): boolean {
  return useSyncExternalStore(
    subscribeVoices,
    () => {
      if (!('speechSynthesis' in window)) return false;
      const voices = window.speechSynthesis.getVoices().map(asChoice);
      if (!voices.length) return false; // not loaded yet
      const best = pickBestVoice(voices, 'ar');
      return !best || scoreVoice(best, 'ar') < BASIC_VOICE_SCORE;
    },
    () => false,
  );
}

export function useNarrator() {
  const ref = useRef<Narrator | null>(null);
  const [supported, setSupported] = useState(true);
  if (typeof window !== 'undefined') ref.current ??= browserNarrator();
  useEffect(() => {
    const n = ref.current ?? browserNarrator();
    ref.current = n;
    setSupported(n.supported);
    const hide = () => {
      n.stop();
    };
    window.addEventListener('pagehide', hide);
    return () => {
      window.removeEventListener('pagehide', hide);
      n.stop();
    };
  }, []);
  const get = useCallback(() => ref.current, []);
  return { get, supported };
}
