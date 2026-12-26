'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { speechText } from './lesson-text';

/** Provider-independent narration. The browser engine is the first implementation; a server TTS can implement the same interface. */
export interface Narrator {
  readonly supported: boolean;
  /**
   * Resolves when speech ends ('ended'), is interrupted ('cancelled') or can't be produced ('failed': no voice for
   * the language, or the server voice is unavailable). Only one utterance plays at a time.
   * `onWord` receives the character offset (in `text`) of the word being spoken.
   */
  /** `server: false` forces the device voice for this call (the admin chose the browser voice). */
  speak(text: string, opts: { lang: 'ar' | 'en'; voiceURI?: string; rate: number; onWord?: (charIndex: number) => void; server?: boolean }): Promise<SpeakResult>;
  stop(): void;
  pause(): void;
  resume(): void;
  /** Starts generating `text`'s audio ahead of time (server voices); speaking it later is then instant. */
  prefetch?(text: string, opts: { lang: 'ar' | 'en'; server?: boolean }): void;
}

export type SpeakResult = 'ended' | 'cancelled' | 'failed';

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
  if (lang === 'ar' && /^(ar-xa|ar-001)/.test(code)) score += 14;
  if (lang === 'ar' && /^(ar-sa|ar-ae|ar-eg)/.test(code)) score += 8;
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
    // Never speak one language with another language's voice, even if it was chosen.
    const chosen = voices.find((v) => v.uri === preferredURI && scoreVoice(v, lang) >= 0);
    if (chosen) return chosen;
  }
  return voices
    .map((v) => ({ v, score: scoreVoice(v, lang) }))
    .filter((x) => x.score >= 0)
    .sort((a, b) => b.score - a.score)[0]?.v;
}

/** First matching voice for this language wins, so a lesson does not switch speakers mid-lesson. */
export function rememberVoice(locked: Map<string, string>, lang: 'ar' | 'en', voices: VoiceChoice[], preferredURI?: string): VoiceChoice | undefined {
  const chosen = pickBestVoice(voices, lang, preferredURI ?? locked.get(lang));
  if (chosen) locked.set(lang, chosen.uri);
  return chosen;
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
  // Sentence ends only. Arabic ، is a clause pause: splitting there drops iʿrāb context for TTS.
  const re = /(?<=[.!?؟。\n])\s+/g;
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

/** Whole sentences packed into chunks of up to `max` characters, so each request keeps its sentence context. */
export function sentenceGroups(text: string, max: number): SpeechChunk[] {
  const out: SpeechChunk[] = [];
  for (const c of speechChunks(text, max)) {
    const last = out.at(-1);
    const end = c.start + c.text.length;
    if (last && end - last.start <= max) last.text = text.slice(last.start, end);
    else out.push({ ...c });
  }
  return out;
}

/** Spoken-text offset reached after `fraction` of the audio: characters plus a pause at punctuation. */
export function charAtFraction(spoken: string, fraction: number): number {
  const weights = [...spoken].map((ch) => (/[.!?؟،,؛;:\n]/.test(ch) ? 7 : 1));
  const total = weights.reduce((a, b) => a + b, 0);
  let acc = 0;
  const target = Math.max(0, Math.min(1, fraction)) * total;
  for (let i = 0; i < weights.length; i++) {
    acc += weights[i] ?? 1;
    if (acc >= target) return i;
  }
  return spoken.length;
}

/**
 * Server neural voice (Gemini TTS through our backend, cached per course). Plays WAV chunks of whole sentences,
 * fetching the next chunk while the current one plays. The highlight follows the audio clock.
 */
/** `url` may be a getter, read per clip: a course lesson moves between lessons without recreating the voice. */
export function serverNarrator(url: string | (() => string)): Narrator & { lastError: () => number | null } {
  const audio = typeof Audio !== 'undefined' ? new Audio() : null;
  const clips = new Map<string, Promise<string>>(); // spoken text → object URL (replays are instant)
  let settle: ((r: SpeakResult) => void) | null = null;
  let generation = 0;
  let lastError: number | null = null;
  let controller: AbortController | null = null;
  // Look-ahead fetches survive moving to the next sentence; only stop() cancels them.
  let ahead = new AbortController();
  const fetchClip = (spoken: string, signal = controller?.signal) => {
    let clip = clips.get(spoken);
    if (!clip) {
      clip = fetch(typeof url === 'function' ? url() : url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: spoken }), signal }).then(async (res) => {
        if (!res.ok || !res.headers.get('content-type')?.startsWith('audio/')) throw new Error(String(res.status));
        return URL.createObjectURL(await res.blob());
      });
      clip.catch(() => clips.delete(spoken));
      // ponytail: unbounded per narrator (a lesson is a few MB); evict oldest if long sessions need it.
      clips.set(spoken, clip);
    }
    return clip;
  };
  const cancel = () => {
    generation += 1;
    controller?.abort();
    controller = null;
    audio?.pause();
    const s = settle;
    settle = null;
    s?.('cancelled');
  };
  return {
    supported: !!audio,
    lastError: () => lastError,
    speak(text, { lang, rate, onWord }) {
      if (!audio || !text.trim()) return Promise.resolve('ended');
      cancel();
      const my = generation;
      controller = new AbortController();
      const chunks = sentenceGroups(text, 450).map((c) => ({ ...c, ...speechText(c.text, lang) }));
      return new Promise<SpeakResult>((resolve) => {
        settle = resolve;
        const finish = (r: SpeakResult) => {
          if (settle !== resolve) return;
          settle = null;
          resolve(r);
        };
        const play = async (i: number) => {
          const chunk = chunks[i];
          if (!chunk) return finish('ended');
          let src: string;
          try {
            src = await fetchClip(chunk.spoken);
          } catch (e) {
            if (generation !== my) return;
            lastError = Number((e as Error).message) || 0;
            return finish('failed');
          }
          if (generation !== my) return;
          const following = chunks[i + 1];
          if (following) void fetchClip(following.spoken, ahead.signal).catch(() => {});
          let raf = 0;
          const tick = () => {
            if (generation !== my) return;
            if (audio.duration > 0) onWord?.(chunk.start + chunk.toShown(charAtFraction(chunk.spoken, audio.currentTime / audio.duration)));
            raf = requestAnimationFrame(tick);
          };
          audio.onended = () => {
            cancelAnimationFrame(raf);
            if (generation !== my) return;
            onWord?.(chunk.start + chunk.text.length);
            void play(i + 1);
          };
          audio.onerror = () => {
            cancelAnimationFrame(raf);
            if (generation === my) finish('failed');
          };
          audio.src = src;
          audio.defaultPlaybackRate = audio.playbackRate = Math.min(1.6, Math.max(0.65, rate));
          try {
            await audio.play();
            if (onWord) raf = requestAnimationFrame(tick);
          } catch {
            if (generation === my) finish('failed');
          }
        };
        void play(0);
      });
    },
    stop() {
      cancel();
      ahead.abort();
      ahead = new AbortController();
    },
    pause() {
      audio?.pause();
    },
    resume() {
      if (audio?.src && settle) void audio.play().catch(() => {});
    },
    prefetch(text, { lang }) {
      if (!audio) return;
      for (const c of sentenceGroups(text, 450)) void fetchClip(speechText(c.text, lang).spoken, ahead.signal).catch(() => {});
    },
  };
}

function asChoice(v: SpeechSynthesisVoice): VoiceChoice {
  return { uri: v.voiceURI, name: v.name, lang: v.lang, localService: v.localService };
}

export function browserNarrator(): Narrator {
  const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
  let settle: ((r: SpeakResult) => void) | null = null;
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
  // One speaker per language for this lesson (the first voice we actually used).
  const locked = new Map<string, string>();
  return {
    supported: !!synth,
    speak(text, { lang, voiceURI, rate, onWord }) {
      if (!synth || !text.trim()) return Promise.resolve('ended');
      // Voices loaded but none speaks this language: fail rather than read it with a foreign voice.
      const installed = synth.getVoices().map(asChoice);
      if (installed.length && !pickBestVoice(installed, lang, voiceURI ?? locked.get(lang))) return Promise.resolve('failed');
      cancelPending();
      const my = generation;
      const wasBusy = synth.speaking || synth.pending;
      synth.cancel();
      hold = 0;
      holdFrom = 0;
      const chunks = speechChunks(text, CHUNK_MAX[lang]);
      // Compact Arabic engines slur above ~0.9; keep English at the requested rate.
      const clampedRate = lang === 'ar' ? Math.min(1.35, Math.max(0.6, rate * 0.88)) : Math.min(1.6, Math.max(0.65, rate));
      const speedKey = `${lang}|${voiceURI ?? ''}|${clampedRate}`;
      return new Promise<SpeakResult>((resolve) => {
        settle = resolve;
        let i = 0;
        const finish = (r: SpeakResult) => {
          if (settle !== resolve) return;
          settle = null;
          resolve(r);
        };
        const next = () => {
          if (generation !== my || settle !== resolve) return finish('cancelled');
          const chunk = chunks[i];
          if (!chunk) return finish('ended');
          // Numbers and acronyms are spoken as words; word events map back to the shown text.
          const said = speechText(chunk.text, lang);
          const u = new SpeechSynthesisUtterance(said.spoken);
          u.rate = clampedRate;
          u.pitch = lang === 'ar' ? 1.05 : 1;
          u.volume = 1;
          const voice = rememberVoice(locked, lang, synth.getVoices().map(asChoice), voiceURI);
          const native = voice && synth.getVoices().find((v) => v.voiceURI === voice.uri);
          if (native) {
            u.voice = native;
            u.lang = native.lang;
          } else {
            // Broad `ar` lets the engine pick a clearer Google/Microsoft voice instead of locking onto compact Maged via ar-SA.
            u.lang = lang === 'ar' ? 'ar' : 'en-US';
          }
          const base = chunk.start;
          const spokenLen = Math.max(1, said.spoken.replace(/\s+/g, ' ').length);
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
              const ci = Math.max(0, Math.min(chunk.text.length, said.toShown(e.charIndex)));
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

/**
 * One narrator per player; speech stops when the player unmounts or the page is hidden.
 * Server Gemini TTS is used when the session asks for it. If it fails, this lesson sticks to the device
 * voice so the speaker does not change mid-lesson. `chooseDeviceVoice` also locks that choice.
 */
export function useNarrator(speechUrl?: string | (() => string)) {
  const device = useRef<Narrator | null>(null);
  const server = useRef<ReturnType<typeof serverNarrator> | null>(null);
  const composite = useRef<Narrator | null>(null);
  const deviceChosen = useRef(false);
  const [deviceVoice, setDeviceVoice] = useState(false);
  const [serverFailed, setServerFailed] = useState(false);
  const [supported, setSupported] = useState(true);
  useEffect(() => {
    const d = browserNarrator();
    const sv = speechUrl ? serverNarrator(speechUrl) : null;
    device.current = d;
    server.current = sv;
    // The server voice (Gemini TTS) speaks both languages when there is one and it isn't turned off for this call.
    const pick = (server: boolean | undefined) => (sv && server !== false && !deviceChosen.current ? sv : d);
    composite.current = {
      supported: d.supported || !!sv?.supported,
      async speak(text, opts) {
        const n = pick(opts.server);
        // Silence only the other voice: sv.stop() would abort the look-ahead clips this sentence is about to play.
        if (n === sv) d.stop();
        else sv?.stop();
        const r = await n.speak(text, opts);
        if (r === 'failed' && n === sv) {
          setServerFailed(true);
          // One speaker for the rest of this lesson: do not bounce back to Gemini after a fallback.
          deviceChosen.current = true;
          setDeviceVoice(true);
          return d.speak(text, opts);
        }
        return r;
      },
      stop() {
        d.stop();
        sv?.stop();
      },
      prefetch(text, opts) {
        if (pick(opts.server) === sv) sv?.prefetch?.(text, opts);
      },
      pause() {
        d.pause();
        sv?.pause();
      },
      resume() {
        d.resume();
        sv?.resume();
      },
    };
    setSupported(composite.current.supported);
    const hide = () => composite.current?.stop();
    window.addEventListener('pagehide', hide);
    return () => {
      window.removeEventListener('pagehide', hide);
      d.stop();
      sv?.stop();
    };
  }, [speechUrl]);
  const get = useCallback(() => composite.current, []);
  const chooseDeviceVoice = useCallback(() => {
    deviceChosen.current = true;
    setDeviceVoice(true);
    setServerFailed(false);
  }, []);
  return { get, supported, serverFailed, deviceVoice: deviceVoice || !speechUrl, chooseDeviceVoice };
}
